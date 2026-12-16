import { captureImageEntries } from '../picker/types'
import type { CaptureImageEntry, MemoCapture } from '../picker/types'
import type { PageMemo } from '../types'
import { isPageMemo, pickMemo } from './memoStore'
import type { LastExport } from './settingsStore'
import { createZip, readZip } from './zip'
import type { Bytes, ZipEntry } from './zip'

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
/** An archive also carries the images of picked areas, by image id. A plain JSON file (exports before 0.3) has none. */
export type ParsedArchive = { ok: true; memos: PageMemo[]; images: Map<string, Blob> } | { ok: false; reason: ImportFailure }

/** Inside an export archive: the memos as JSON, and the images beside it. */
export const ARCHIVE_MEMOS_FILE = 'memos.json'

/** Where one captured image sits in an export archive, and in any folder made from one. */
export function archiveImagePath(capture: Pick<CaptureImageEntry, 'imageId' | 'image'>): string {
  const extension = capture.image.type === 'image/png' ? 'png' : capture.image.type === 'image/jpeg' ? 'jpg' : 'webp'
  return `images/${capture.imageId}.${extension}`
}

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
  return `webside-notes-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`
}

/**
 * The export file, always a ZIP: `memos.json` (the WebsideExport JSON) and
 * `images/<id>.webp` for each picked area. An image that can no longer be read
 * is left out; its memo imports with "No image".
 */
export async function buildArchive(memos: PageMemo[], now: Date, readImage: (imageId: string) => Promise<Blob | undefined>): Promise<Blob> {
  const entries: ZipEntry[] = [{ name: ARCHIVE_MEMOS_FILE, data: new TextEncoder().encode(JSON.stringify(buildExport(memos, now), null, 2)) }]
  for (const memo of memos) {
    if (!memo.capture) continue
    for (const entry of captureImageEntries(memo.capture)) {
      const image = await readImage(entry.imageId)
      if (image) entries.push({ name: archiveImagePath(entry), data: new Uint8Array(await image.arrayBuffer()) })
    }
  }
  return createZip(entries, now)
}

/** Reads an export archive: the memos as parseImport sees them, and the images they point to. */
export async function parseArchive(buffer: ArrayBuffer): Promise<ParsedArchive> {
  let files: Map<string, Bytes>
  try {
    files = await readZip(buffer)
  } catch {
    return { ok: false, reason: 'wrong-format' }
  }
  const memosFile = files.get(ARCHIVE_MEMOS_FILE)
  if (!memosFile) return { ok: false, reason: 'wrong-format' }
  const parsed = parseImport(new TextDecoder().decode(memosFile))
  if (!parsed.ok) return parsed
  const images = new Map<string, Blob>()
  for (const memo of parsed.memos) {
    if (!memo.capture) continue
    for (const entry of captureImageEntries(memo.capture)) {
      const data = files.get(archiveImagePath(entry))
      if (data) images.set(entry.imageId, new Blob([data], { type: entry.image.type }))
    }
  }
  return { ok: true, memos: parsed.memos, images }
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
