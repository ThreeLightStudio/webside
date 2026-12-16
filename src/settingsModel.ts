import { planImport } from './store/exportImport'
import type { LastExport } from './store/settingsStore'
import type { PageMemo } from './types'

export const MAX_IMPORT_BYTES = 50 * 1024 * 1024
/** An export with images is larger: its pictures, not its text, set this limit. */
export const MAX_ARCHIVE_IMPORT_BYTES = 500 * 1024 * 1024
const DAY_MS = 24 * 60 * 60 * 1000
const MONTH_DAYS = 30

/** Import refuses a file over its limit (50 MB for JSON) before reading it. */
export function isImportSizeAllowed(bytes: number, limit = MAX_IMPORT_BYTES): boolean {
  return Number.isFinite(bytes) && bytes >= 0 && bytes <= limit
}

export type LastExportLabel =
  | { kind: 'never' }
  | { kind: 'justNow' }
  | { kind: 'date'; date: Date }

/** `justExported` is true for the rest of the visit after an export. An unreadable stored date counts as never. */
export function lastExportLabel({ lastExport, justExported }: { lastExport: LastExport | undefined; justExported: boolean }): LastExportLabel {
  if (justExported) return { kind: 'justNow' }
  if (!lastExport) return { kind: 'never' }
  const date = new Date(lastExport.at)
  return Number.isNaN(date.getTime()) ? { kind: 'never' } : { kind: 'date', date }
}

export type ReminderInfo =
  | { kind: 'never'; added: number }
  | { kind: 'since'; months: number; added: number }

/**
 * Numbers for the reminder text. `added` counts memos created after the last
 * export (all memos if never exported); `months` is whole 30-day months, at least 1.
 */
export function reminderInfo({ lastExport, memos, now }: { lastExport: LastExport | undefined; memos: PageMemo[]; now: Date }): ReminderInfo {
  const exportedAt = lastExport ? new Date(lastExport.at).getTime() : Number.NaN
  if (Number.isNaN(exportedAt)) return { kind: 'never', added: memos.length }
  const added = memos.filter((memo) => new Date(memo.createdAt).getTime() > exportedAt).length
  const months = Math.max(1, Math.floor((now.getTime() - exportedAt) / DAY_MS / MONTH_DAYS))
  return { kind: 'since', months, added }
}

export type ImportSummary = { fileName: string; total: number; skipped: number; toAdd: PageMemo[] }

export function importSummary(fileName: string, existing: PageMemo[], incoming: PageMemo[]): ImportSummary {
  const { toAdd, skipped } = planImport(existing, incoming)
  return { fileName, total: incoming.length, skipped, toAdd }
}

export function isApplePlatform(platform: string | undefined): boolean {
  return /mac|iphone|ipad/i.test(platform ?? '')
}

export type ShortcutLabels = { toggle: string[]; pick: string[]; fullPage: string[]; save: string[]; apple: boolean }

/** Toggle is `Alt+L`, area picker `Alt+Shift+L`, full page `Alt+Shift+P` in the manifest: Alt is Option on macOS. */
export function shortcutLabels(platform: string | undefined): ShortcutLabels {
  if (isApplePlatform(platform)) return { toggle: ['⌥', 'L'], pick: ['⌥', '⇧', 'L'], fullPage: ['⌥', '⇧', 'P'], save: ['⌘', '↵'], apple: true }
  return { toggle: ['Alt', 'L'], pick: ['Alt', 'Shift', 'L'], fullPage: ['Alt', 'Shift', 'P'], save: ['Ctrl', 'Enter'], apple: false }
}

export function currentPlatform(): string | undefined {
  if (typeof navigator === 'undefined') return undefined
  const withUserAgentData = navigator as Navigator & { userAgentData?: { platform?: string } }
  return withUserAgentData.userAgentData?.platform ?? navigator.platform
}
