import { describe, expect, it } from 'vitest'
import { buildExport, exportFileName, parseImport, planImport, shouldRemindExport } from '../src/store/exportImport'
import type { PageMemo } from '../src/types'

function memo(id: string, createdAt = '2026-11-01T00:00:00.000Z', overrides: Partial<PageMemo> = {}): PageMemo {
  return { id, url: 'https://example.com/a', note: `note ${id}`, createdAt, ...overrides }
}

const NOW = new Date('2026-12-04T12:00:00.000Z')
const DAY = 24 * 60 * 60 * 1000

describe('export and import', () => {
  it('builds an export with memos oldest first and round-trips through parseImport', () => {
    const memos = [memo('b', '2026-11-05T00:00:00.000Z', { title: 'T', mediaTimeSeconds: 12 }), memo('a', '2026-10-01T00:00:00.000Z', { updatedAt: '2026-10-02T00:00:00.000Z' })]
    const file = buildExport(memos, NOW)
    expect(file).toMatchObject({ format: 'webside-notes', version: 1, exportedAt: NOW.toISOString() })
    expect(file.memos.map((item) => item.id)).toEqual(['a', 'b'])
    expect(parseImport(JSON.stringify(file))).toEqual({ ok: true, memos: file.memos })
  })

  it('carries a memo position through export and import', () => {
    const position = { scrollY: 1200, pageHeight: 9000, viewportHeight: 800, anchorText: 'A heading', quotePrefix: 'before', quoteSuffix: 'after' }
    const file = buildExport([memo('a', '2026-10-01T00:00:00.000Z', { selectedText: 'quoted', position })], NOW)
    const parsed = parseImport(JSON.stringify(file))
    expect(parsed.ok && parsed.memos[0]?.position).toEqual(position)
  })

  it('names the file with the local date', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe('webside-notes-2026-01-05.zip')
    expect(exportFileName(new Date(2026, 11, 31, 0, 0))).toBe('webside-notes-2026-12-31.zip')
  })

  const valid = { format: 'webside-notes', version: 1, exportedAt: NOW.toISOString(), memos: [memo('a')] }

  it.each([
    ['not-json', '{nope'],
    ['wrong-format', JSON.stringify({ ...valid, format: 'other' })],
    ['wrong-format', 'null'],
    ['wrong-format', '[]'],
    ['unsupported-version', JSON.stringify({ ...valid, version: 2 })],
    ['invalid-memo', JSON.stringify({ ...valid, memos: 'x' })],
    ['invalid-memo', JSON.stringify({ ...valid, memos: [memo('a'), { id: 'b' }] })]
  ])('fails with %s', (reason, text) => {
    expect(parseImport(text)).toEqual({ ok: false, reason })
  })

  it('collapses duplicate ids keeping the first and strips unknown fields', () => {
    const text = JSON.stringify({ ...valid, memos: [{ ...memo('a'), extra: 'x' }, memo('a', '2026-11-02T00:00:00.000Z', { note: 'dup' }), memo('b')] })
    const result = parseImport(text)
    expect(result).toEqual({ ok: true, memos: [memo('a'), memo('b')] })
  })

  it('plans an import that only adds', () => {
    const plan = planImport([memo('a'), memo('b')], [memo('b', undefined, { note: 'changed' }), memo('c')])
    expect(plan).toEqual({ toAdd: [memo('c')], skipped: 1 })
  })
})

describe('shouldRemindExport', () => {
  const at = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString()

  it('stays quiet without memos', () => {
    expect(shouldRemindExport({ lastExport: undefined, memos: [], now: NOW })).toBe(false)
  })

  it('never exported: counts from the oldest memo, strictly more than 30 days', () => {
    expect(shouldRemindExport({ lastExport: undefined, memos: [memo('a', at(30))], now: NOW })).toBe(false)
    expect(shouldRemindExport({ lastExport: undefined, memos: [memo('a', at(30.001))], now: NOW })).toBe(true)
    expect(shouldRemindExport({ lastExport: undefined, memos: [memo('a', at(2)), memo('b', at(40))], now: NOW })).toBe(true)
  })

  it('exported before: needs a memo newer than the export and more than 30 days since it', () => {
    const lastExport = (days: number) => ({ at: at(days), memoCount: 1 })
    expect(shouldRemindExport({ lastExport: lastExport(30), memos: [memo('a', at(10))], now: NOW })).toBe(false)
    expect(shouldRemindExport({ lastExport: lastExport(31), memos: [memo('a', at(10))], now: NOW })).toBe(true)
    expect(shouldRemindExport({ lastExport: lastExport(60), memos: [memo('a', at(90))], now: NOW })).toBe(false)
    expect(shouldRemindExport({ lastExport: lastExport(60), memos: [memo('a', at(60))], now: NOW })).toBe(false)
  })
})
