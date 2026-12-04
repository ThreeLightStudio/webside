import type { PageMemo } from '../types'
import { isPageMemo, pickMemo } from './memoStore'
import type { LastExport } from './settingsStore'

export const EXPORT_FORMAT = 'webside-notes'
export const EXPORT_VERSION = 1
export const REMIND_AFTER_MS = 30 * 24 * 60 * 60 * 1000

export type WebsideExport = {
  format: typeof EXPORT_FORMAT
  version: typeof EXPORT_VERSION
  exportedAt: string
  memos: PageMemo[]
}

export type ImportFailure = 'not-json' | 'wrong-format' | 'unsupported-version' | 'invalid-memo'
export type ParsedImport = { ok: true; memos: PageMemo[] } | { ok: false; reason: ImportFailure }

function time(memo: PageMemo): number {
  return new Date(memo.createdAt).getTime()
}

/** Oldest first, so two exports of similar data diff cleanly. */
export function buildExport(memos: PageMemo[], now: Date): WebsideExport {
  const sorted = [...memos].sort((left, right) => time(left) - time(right) || left.id.localeCompare(right.id))
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), memos: sorted.map(pickMemo) }
}

/** Uses the local calendar date: the file is named for the day the user saw. */
export function exportFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `webside-notes-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

export function parseImport(text: string): ParsedImport {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  const file = parsed as Partial<Record<keyof WebsideExport, unknown>> | null
  if (!file || typeof file !== 'object' || file.format !== EXPORT_FORMAT) return { ok: false, reason: 'wrong-format' }
  if (file.version !== EXPORT_VERSION) return { ok: false, reason: 'unsupported-version' }
  if (!Array.isArray(file.memos) || !file.memos.every(isPageMemo)) return { ok: false, reason: 'invalid-memo' }
  const seen = new Set<string>()
  const memos: PageMemo[] = []
  for (const memo of file.memos) {
    if (seen.has(memo.id)) continue
    seen.add(memo.id)
    memos.push(pickMemo(memo))
  }
  return { ok: true, memos }
}

/** Import only adds: a memo whose id already exists is never overwritten. */
export function planImport(existing: PageMemo[], incoming: PageMemo[]): { toAdd: PageMemo[]; skipped: number } {
  const known = new Set(existing.map((memo) => memo.id))
  const toAdd = incoming.filter((memo) => !known.has(memo.id))
  return { toAdd, skipped: incoming.length - toAdd.length }
}

/**
 * Remind when there is something not yet backed up and more than 30 days have
 * passed since the last export (or, never exported, since the oldest memo).
 */
export function shouldRemindExport({ lastExport, memos, now }: { lastExport: LastExport | undefined; memos: PageMemo[]; now: Date }): boolean {
  if (memos.length === 0) return false
  const exportedAt = lastExport ? new Date(lastExport.at).getTime() : Number.NaN
  const reference = Number.isNaN(exportedAt) ? Math.min(...memos.map(time)) : exportedAt
  const hasNewMemo = Number.isNaN(exportedAt) || memos.some((memo) => time(memo) > reference)
  return hasNewMemo && now.getTime() - reference > REMIND_AFTER_MS
}
