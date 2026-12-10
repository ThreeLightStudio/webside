import { describe, expect, it, vi } from 'vitest'
import { memoryKv } from '../src/store/kv'
import { getMemo, isPageMemo, listMemos, memosForUrl, putMemo, putMemos, removeMemo, subscribeMemos, updateMemoNote } from '../src/store/memoStore'
import type { PageMemo } from '../src/types'

function memo(id: string, overrides: Partial<PageMemo> = {}): PageMemo {
  return { id, url: 'https://example.com/a', note: `note ${id}`, createdAt: '2026-11-01T00:00:00.000Z', ...overrides }
}

describe('isPageMemo', () => {
  it('accepts a minimal and a full memo', () => {
    expect(isPageMemo(memo('1'))).toBe(true)
    expect(isPageMemo(memo('1', { title: 't', selectedText: 's', mediaTimeSeconds: 0, updatedAt: '2026-11-02T00:00:00.000Z' }))).toBe(true)
    expect(isPageMemo(memo('1', { position: { scrollY: 0, pageHeight: 3000, viewportHeight: 800, anchorText: 'top' } }))).toBe(true)
  })

  it.each([
    ['null', null],
    ['a string', 'memo'],
    ['missing note', { id: '1', url: 'u', createdAt: '2026-11-01T00:00:00.000Z' }],
    ['empty id', { id: '', url: 'u', note: 'n', createdAt: '2026-11-01T00:00:00.000Z' }],
    ['unparsable createdAt', { id: '1', url: 'u', note: 'n', createdAt: 'yesterday' }],
    ['numeric title', { id: '1', url: 'u', note: 'n', createdAt: '2026-11-01T00:00:00.000Z', title: 3 }],
    ['infinite media time', { id: '1', url: 'u', note: 'n', createdAt: '2026-11-01T00:00:00.000Z', mediaTimeSeconds: Infinity }],
    ['numeric updatedAt', { id: '1', url: 'u', note: 'n', createdAt: '2026-11-01T00:00:00.000Z', updatedAt: 5 }],
    ['position without heights', { id: '1', url: 'u', note: 'n', createdAt: '2026-11-01T00:00:00.000Z', position: { scrollY: 10 } }]
  ])('rejects %s', (_name, value) => {
    expect(isPageMemo(value)).toBe(false)
  })
})

describe('memo store', () => {
  it('lists newest first and ignores junk and unrelated keys', async () => {
    const kv = memoryKv({ 'webside:memo:junk': { nope: true }, 'webside:locale': 'ko', 'other:memo:x': memo('x') })
    await putMemos(kv, [memo('old', { createdAt: '2026-10-01T00:00:00.000Z' }), memo('new', { createdAt: '2026-11-05T00:00:00.000Z' }), memo('mid', { createdAt: '2026-10-20T00:00:00.000Z' })])
    expect((await listMemos(kv)).map((item) => item.id)).toEqual(['new', 'mid', 'old'])
  })

  it('stores each memo under its own key and writes a batch in one call', async () => {
    const kv = memoryKv()
    const set = vi.spyOn(kv, 'set')
    await putMemos(kv, [memo('1'), memo('2')])
    expect(set).toHaveBeenCalledTimes(1)
    expect(Object.keys(await kv.getAll()).sort()).toEqual(['webside:memo:1', 'webside:memo:2'])
    expect(await getMemo(kv, '2')).toEqual(memo('2'))
    expect(await getMemo(kv, 'nope')).toBeUndefined()
  })

  it('removes a memo and returns it so it can be restored', async () => {
    const kv = memoryKv()
    await putMemo(kv, memo('1'))
    const removed = await removeMemo(kv, '1')
    expect(removed).toEqual(memo('1'))
    expect(await listMemos(kv)).toEqual([])
    expect(await removeMemo(kv, '1')).toBeUndefined()
    await putMemo(kv, removed as PageMemo)
    expect(await getMemo(kv, '1')).toEqual(memo('1'))
  })

  it('edits the note: trims, sets updatedAt, keeps createdAt', async () => {
    const kv = memoryKv()
    await putMemo(kv, memo('1'))
    const now = new Date('2026-12-01T09:00:00.000Z')
    const updated = await updateMemoNote(kv, '1', '  better  \n', now)
    expect(updated).toEqual({ ...memo('1'), note: 'better', updatedAt: now.toISOString() })
    expect(await getMemo(kv, '1')).toEqual(updated)
  })

  it('returns undefined for a missing memo and throws RangeError for a blank note', async () => {
    const kv = memoryKv()
    await putMemo(kv, memo('1'))
    expect(await updateMemoNote(kv, 'nope', 'text', new Date())).toBeUndefined()
    await expect(updateMemoNote(kv, '1', ' \n ', new Date())).rejects.toBeInstanceOf(RangeError)
    expect((await getMemo(kv, '1'))?.note).toBe('note 1')
  })

  it('lets a memo that holds a quote be left with nothing written', async () => {
    const kv = memoryKv()
    await putMemo(kv, { ...memo('1'), selectedText: 'quoted' })
    const updated = await updateMemoNote(kv, '1', '  ', new Date('2026-12-01T09:00:00.000Z'))
    expect(updated?.note).toBe('')
    expect(isPageMemo(await getMemo(kv, '1'))).toBe(true)
  })

  it('notifies only for memo keys', async () => {
    const kv = memoryKv()
    const cb = vi.fn()
    const stop = subscribeMemos(kv, cb)
    await kv.set({ 'webside:locale': 'en' })
    expect(cb).not.toHaveBeenCalled()
    await putMemo(kv, memo('1'))
    await removeMemo(kv, '1')
    expect(cb).toHaveBeenCalledTimes(2)
    stop()
    await putMemo(kv, memo('2'))
    expect(cb).toHaveBeenCalledTimes(2)
  })

  it('finds the memos of a page across address forms', () => {
    const memos = [
      memo('a', { url: 'https://www.example.com/post/?utm_source=x#top' }),
      memo('b', { url: 'https://example.com/other' }),
      memo('c', { url: 'https://www.youtube.com/watch?v=abcdefghijk&t=30s' })
    ]
    expect(memosForUrl(memos, 'https://example.com/post').map((item) => item.id)).toEqual(['a'])
    expect(memosForUrl(memos, 'https://youtu.be/abcdefghijk?t=90').map((item) => item.id)).toEqual(['c'])
    expect(memosForUrl(memos, 'https://example.com/none')).toEqual([])
  })
})
