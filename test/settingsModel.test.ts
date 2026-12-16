import { describe, expect, it } from 'vitest'
import { MAX_IMPORT_BYTES, importSummary, isImportSizeAllowed, lastExportLabel, reminderInfo, shortcutLabels } from '../src/settingsModel'
import type { PageMemo } from '../src/types'

const memo = (id: string, createdAt: string) => ({ id, createdAt }) as PageMemo
const now = new Date('2026-12-04T09:00:00Z')

describe('lastExportLabel', () => {
  it('picks never, just now, or the date', () => {
    expect(lastExportLabel({ lastExport: undefined, justExported: false })).toEqual({ kind: 'never' })
    expect(lastExportLabel({ lastExport: { at: '2026-11-28T00:00:00Z', memoCount: 3 }, justExported: true })).toEqual({ kind: 'justNow' })
    const label = lastExportLabel({ lastExport: { at: '2026-11-28T00:00:00Z', memoCount: 3 }, justExported: false })
    expect(label.kind).toBe('date')
  })
  it('treats an unreadable stored date as never', () => {
    expect(lastExportLabel({ lastExport: { at: 'x', memoCount: 1 }, justExported: false })).toEqual({ kind: 'never' })
  })
})

describe('reminderInfo', () => {
  const memos = [memo('a', '2026-09-01T00:00:00Z'), memo('b', '2026-11-01T00:00:00Z'), memo('c', '2026-11-20T00:00:00Z')]
  it('counts all memos when never exported', () => {
    expect(reminderInfo({ lastExport: undefined, memos, now })).toEqual({ kind: 'never', added: 3 })
  })
  it('counts memos created after the last export and whole months', () => {
    expect(reminderInfo({ lastExport: { at: '2026-10-30T00:00:00Z', memoCount: 1 }, memos, now })).toEqual({ kind: 'since', months: 1, added: 2 })
    expect(reminderInfo({ lastExport: { at: '2026-08-01T00:00:00Z', memoCount: 1 }, memos, now })).toEqual({ kind: 'since', months: 4, added: 3 })
  })
})

describe('importSummary', () => {
  it('separates what is already here from what is added', () => {
    const existing = [memo('a', '2026-01-01T00:00:00Z'), memo('b', '2026-01-02T00:00:00Z')]
    const incoming = [memo('b', '2026-01-02T00:00:00Z'), memo('c', '2026-01-03T00:00:00Z'), memo('d', '2026-01-04T00:00:00Z')]
    const summary = importSummary('f.json', existing, incoming)
    expect(summary).toMatchObject({ fileName: 'f.json', total: 3, skipped: 1 })
    expect(summary.toAdd.map((m) => m.id)).toEqual(['c', 'd'])
  })
})

describe('isImportSizeAllowed', () => {
  it('accepts up to 50 MB and rejects above', () => {
    expect(isImportSizeAllowed(0)).toBe(true)
    expect(isImportSizeAllowed(MAX_IMPORT_BYTES)).toBe(true)
    expect(isImportSizeAllowed(MAX_IMPORT_BYTES + 1)).toBe(false)
    expect(isImportSizeAllowed(Number.NaN)).toBe(false)
  })
})

describe('shortcutLabels', () => {
  it('follows the manifest key (Control) on macOS', () => {
    expect(shortcutLabels('macOS')).toEqual({ toggle: ['⌥', 'L'], pick: ['⌥', '⇧', 'L'], fullPage: ['⌥', '⇧', 'P'], save: ['⌘', '↵'], apple: true })
  })
  it('uses Ctrl elsewhere', () => {
    expect(shortcutLabels('Win32')).toEqual({ toggle: ['Alt', 'L'], pick: ['Alt', 'Shift', 'L'], fullPage: ['Alt', 'Shift', 'P'], save: ['Ctrl', 'Enter'], apple: false })
    expect(shortcutLabels(undefined).apple).toBe(false)
  })
})
