import { describe, expect, it } from 'vitest'
import type { PageMemo } from '../src/types'
import { isUndoOpen, startUndo, undoRemainingMs, UNDO_WINDOW_MS } from '../src/undoWindow'

const memo: PageMemo = { id: 'a', url: 'https://example.com', note: 'x', createdAt: '2026-12-01T00:00:00.000Z' }
const other: PageMemo = { ...memo, id: 'b' }

describe('undo window', () => {
  it('stays open for five seconds after a delete', () => {
    const pending = startUndo(memo, 1000)
    expect(UNDO_WINDOW_MS).toBe(5000)
    expect(isUndoOpen(pending, 1000)).toBe(true)
    expect(isUndoOpen(pending, 5999)).toBe(true)
    expect(isUndoOpen(pending, 6000)).toBe(false)
    expect(undoRemainingMs(pending, 4000)).toBe(2000)
    expect(undoRemainingMs(pending, 9000)).toBe(0)
  })

  it('keeps the removed memo whole so undo restores the same id and creation time', () => {
    expect(startUndo(memo, 0).memo).toBe(memo)
  })

  it('a second delete replaces the first and restarts the window', () => {
    const second = startUndo(other, 4000)
    expect(second.memo.id).toBe('b')
    expect(isUndoOpen(second, 8000)).toBe(true)
  })

  it('is closed when nothing is pending', () => {
    expect(isUndoOpen(undefined, 0)).toBe(false)
    expect(undoRemainingMs(undefined, 0)).toBe(0)
  })
})
