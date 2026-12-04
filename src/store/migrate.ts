import type { PageMemo } from '../types'
import { withLock } from './kv'
import type { Kv } from './kv'
import { memoKey } from './memoStore'
import { DRAFTS_KEY, LOCALE_KEY } from './settingsStore'

// Self-contained on purpose: the old storage module is going away, and the old
// `contextShelf:*` keys are only ever read here, never changed or deleted.

export const SCHEMA_KEY = 'webside:schema'
const SCHEMA_VERSION = 1
const MIGRATE_LOCK_NAME = 'webside:migrate'
const OLD_DATA_KEY = 'contextShelf:v1'
const OLD_LOCALE_KEY = 'contextShelf:locale-preference:v1'
const OLD_DRAFTS_KEY = 'contextShelf:drafts:v1'

/** Demo memos that v1–v3 wrote into every installation; they were never the user's. */
const LEGACY_SEED_MEMORY_IDS = new Set(['memory-stripe-beta', 'memory-stripe-launch'])

type LegacyUrlMemory = {
  id?: unknown
  url?: unknown
  note?: unknown
  createdAt?: unknown
  captureId?: unknown
  title?: unknown
  selectedText?: unknown
  mediaTimeSeconds?: unknown
}

type LegacyOutboxItem = {
  memoryId?: unknown
  capture: { id: string; data?: { context?: { browser?: { title?: unknown } } } }
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function mediaTime(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function isOutboxItem(value: unknown): value is LegacyOutboxItem {
  const item = value as Partial<LegacyOutboxItem> | null
  return typeof item?.capture?.id === 'string'
}

function normalizeMemo(value: unknown): PageMemo | undefined {
  const memo = value as Record<string, unknown> | null
  const id = text(memo?.id)
  const url = text(memo?.url)
  const note = text(memo?.note)
  const createdAt = text(memo?.createdAt)
  if (!id || !url || !note || !createdAt || Number.isNaN(new Date(createdAt).getTime())) return undefined
  const title = text(memo?.title)
  const selectedText = text(memo?.selectedText)
  const mediaTimeSeconds = mediaTime(memo?.mediaTimeSeconds)
  return {
    id,
    url,
    ...(title ? { title } : {}),
    note,
    ...(selectedText ? { selectedText } : {}),
    ...(mediaTimeSeconds !== undefined ? { mediaTimeSeconds } : {}),
    createdAt
  }
}

/**
 * A v1–v3 memo becomes a page memo. Its id becomes the id of the capture that
 * was created for it, when that is still known (kept on the memo or in the
 * outbox), so ids stay stable across the move.
 */
function migrateLegacyMemories(memories: unknown, outbox: LegacyOutboxItem[]): PageMemo[] {
  if (!Array.isArray(memories)) return []
  const browserTitleByCapture = new Map(outbox.map((item) => [item.capture.id, item.capture.data?.context?.browser?.title]))
  const captureByMemory = new Map(outbox.filter((item) => typeof item.memoryId === 'string').map((item) => [item.memoryId as string, item.capture.id]))
  return (memories as LegacyUrlMemory[]).flatMap((memory) => {
    if (typeof memory?.id !== 'string' || LEGACY_SEED_MEMORY_IDS.has(memory.id)) return []
    const id = text(memory.captureId) ?? captureByMemory.get(memory.id) ?? memory.id
    const memo = normalizeMemo({ ...memory, id, title: text(memory.title) ?? text(browserTitleByCapture.get(id)) })
    return memo ? [memo] : []
  })
}

function parseStored(value: unknown): Record<string, unknown> | undefined {
  if (typeof value === 'string') {
    try {
      return parseStored(JSON.parse(value))
    } catch {
      return undefined
    }
  }
  return value && typeof value === 'object' ? value as Record<string, unknown> : undefined
}

/** The memos of whichever schema the old data was in. */
export function memosFromOldData(value: unknown): PageMemo[] {
  const stored = parseStored(value)
  if (!stored) return []
  if (stored.schemaVersion === 4) return Array.isArray(stored.memos) ? stored.memos.flatMap((memo) => normalizeMemo(memo) ?? []) : []
  const sync = stored.sync as { outbox?: unknown } | undefined
  const outbox = Array.isArray(sync?.outbox) ? sync.outbox.filter(isOutboxItem) : []
  return migrateLegacyMemories(stored.memories, outbox)
}

async function migrate(kv: Kv): Promise<{ migrated: boolean; memoCount: number }> {
  const existing = await kv.getAll()
  if (existing[SCHEMA_KEY] === SCHEMA_VERSION) return { migrated: false, memoCount: 0 }

  const memos = memosFromOldData(existing[OLD_DATA_KEY])
  const writes: Record<string, unknown> = {}
  for (const memo of memos) {
    // Keep a memo the new store already has (a previous partial run, or one edited since).
    if (!(memoKey(memo.id) in existing)) writes[memoKey(memo.id)] = memo
  }
  if (!(LOCALE_KEY in existing) && OLD_LOCALE_KEY in existing) writes[LOCALE_KEY] = existing[OLD_LOCALE_KEY]
  if (!(DRAFTS_KEY in existing) && OLD_DRAFTS_KEY in existing) writes[DRAFTS_KEY] = existing[OLD_DRAFTS_KEY]
  if (Object.keys(writes).length > 0) await kv.set(writes)

  // The marker comes last: an interrupted run has none and simply runs again.
  await kv.set({ [SCHEMA_KEY]: SCHEMA_VERSION })
  return { migrated: true, memoCount: memos.length }
}

/** Safe to call from every surface on startup; see the note on the old keys above. */
export async function ensureMigrated(kv: Kv): Promise<{ migrated: boolean; memoCount: number }> {
  if ((await kv.get([SCHEMA_KEY]))[SCHEMA_KEY] === SCHEMA_VERSION) return { migrated: false, memoCount: 0 }
  return await withLock(MIGRATE_LOCK_NAME, () => migrate(kv))
}
