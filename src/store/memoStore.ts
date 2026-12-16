import { isMemoPosition, pickPosition } from '../memoPosition'
import { normalizeUrl } from '../normalizeUrl'
import type { MemoCapture } from '../picker/types'
import type { PageMemo } from '../types'
import { withLock } from './kv'
import type { Kv } from './kv'

export const MEMO_KEY_PREFIX = 'webside:memo:'
const DATA_LOCK_NAME = 'webside:data'

export function memoKey(id: string): string {
  return `${MEMO_KEY_PREFIX}${id}`
}

function optional(value: unknown, check: (value: unknown) => boolean): boolean {
  return value === undefined || check(value)
}

function isCaptureImageEntry(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return typeof entry.imageId === 'string' && entry.imageId !== ''
    && typeof entry.image === 'object' && entry.image !== null
}

/** Shallow: enough that the screens can rely on the fields they read. */
function isMemoCapture(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const capture = value as Record<string, unknown>
  const isPick = capture.kind === 'element' || capture.kind === 'region'
  return (isPick || capture.kind === 'pasted' || capture.kind === 'fullpage')
    && typeof capture.imageId === 'string' && capture.imageId !== ''
    && typeof capture.title === 'string'
    && Array.isArray(capture.headings)
    && (isPick ? (typeof capture.rect === 'object' && capture.rect !== null) : optional(capture.rect, (rect) => typeof rect === 'object' && rect !== null))
    && typeof capture.image === 'object' && capture.image !== null
    && optional(capture.extraImages, (list) => Array.isArray(list) && list.every(isCaptureImageEntry))
}

export function isPageMemo(value: unknown): value is PageMemo {
  if (!value || typeof value !== 'object') return false
  const memo = value as Record<string, unknown>
  return typeof memo.id === 'string' && memo.id !== ''
    && typeof memo.url === 'string'
    && typeof memo.note === 'string'
    && typeof memo.createdAt === 'string' && !Number.isNaN(new Date(memo.createdAt).getTime())
    && optional(memo.title, (title) => typeof title === 'string')
    && optional(memo.selectedText, (text) => typeof text === 'string')
    && optional(memo.capture, isMemoCapture)
    && optional(memo.position, isMemoPosition)
    && optional(memo.mediaTimeSeconds, (time) => typeof time === 'number' && Number.isFinite(time))
    && optional(memo.updatedAt, (at) => typeof at === 'string')
}

/** A copy that carries only the known fields. */
export function pickMemo(memo: PageMemo): PageMemo {
  return {
    id: memo.id,
    url: memo.url,
    ...(memo.title !== undefined ? { title: memo.title } : {}),
    note: memo.note,
    ...(memo.selectedText !== undefined ? { selectedText: memo.selectedText } : {}),
    ...(memo.capture !== undefined ? { capture: memo.capture } : {}),
    ...(memo.position !== undefined ? { position: pickPosition(memo.position) } : {}),
    ...(memo.mediaTimeSeconds !== undefined ? { mediaTimeSeconds: memo.mediaTimeSeconds } : {}),
    createdAt: memo.createdAt,
    ...(memo.updatedAt !== undefined ? { updatedAt: memo.updatedAt } : {})
  }
}

function time(memo: PageMemo): number {
  return new Date(memo.createdAt).getTime()
}

/** All memos, newest first. */
export async function listMemos(kv: Kv): Promise<PageMemo[]> {
  const all = await kv.getAll()
  const memos = Object.entries(all).filter(([key, value]) => key.startsWith(MEMO_KEY_PREFIX) && isPageMemo(value)).map(([, value]) => value as PageMemo)
  return memos.sort((left, right) => time(right) - time(left) || right.id.localeCompare(left.id))
}

export async function getMemo(kv: Kv, id: string): Promise<PageMemo | undefined> {
  const value = (await kv.get([memoKey(id)]))[memoKey(id)]
  return isPageMemo(value) ? value : undefined
}

export async function putMemo(kv: Kv, memo: PageMemo): Promise<void> {
  await kv.set({ [memoKey(memo.id)]: memo })
}

/** One storage write, so either every memo is saved or none is. */
export async function putMemos(kv: Kv, memos: PageMemo[]): Promise<void> {
  if (memos.length === 0) return
  await kv.set(Object.fromEntries(memos.map((memo) => [memoKey(memo.id), memo])))
}

/** Returns what was removed so the caller can undo with `putMemo`. */
export async function removeMemo(kv: Kv, id: string): Promise<PageMemo | undefined> {
  return await withLock(DATA_LOCK_NAME, async () => {
    const removed = await getMemo(kv, id)
    if (removed) await kv.remove([memoKey(id)])
    return removed
  })
}

/** A memo may be only a quote: selected text or a picked area, with nothing written. */
export function hasQuote(memo: Pick<PageMemo, 'selectedText' | 'capture'>): boolean {
  return Boolean(memo.selectedText?.trim() || memo.capture)
}

/**
 * Throws RangeError for a blank note on a memo without a quote: clearing the
 * only content is a removal, which the caller must ask for.
 */
export async function updateMemoNote(kv: Kv, id: string, note: string, now: Date): Promise<PageMemo | undefined> {
  const trimmed = note.trim()
  return await withLock(DATA_LOCK_NAME, async () => {
    const current = await getMemo(kv, id)
    if (!current) return undefined
    if (trimmed === '' && !hasQuote(current)) throw new RangeError('A memo without a quote cannot have an empty note.')
    const next: PageMemo = { ...current, note: trimmed, updatedAt: now.toISOString() }
    await putMemo(kv, next)
    return next
  })
}

export async function updateMemoCapture(kv: Kv, id: string, capture: MemoCapture, now: Date): Promise<PageMemo | undefined> {
  return await withLock(DATA_LOCK_NAME, async () => {
    const current = await getMemo(kv, id)
    if (!current) return undefined
    const next: PageMemo = { ...current, capture, updatedAt: now.toISOString() }
    await putMemo(kv, next)
    return next
  })
}

/** Calls back only when a memo changed, not for settings or drafts. */
export function subscribeMemos(kv: Kv, cb: () => void): () => void {
  return kv.subscribe((changes) => {
    if (Object.keys(changes).some((key) => key.startsWith(MEMO_KEY_PREFIX))) cb()
  })
}

/** Memos written on the same page, whatever form its address had at the time. */
export function memosForUrl(memos: PageMemo[], url: string): PageMemo[] {
  const target = normalizeUrl(url)
  return memos.filter((memo) => normalizeUrl(memo.url) === target)
}
