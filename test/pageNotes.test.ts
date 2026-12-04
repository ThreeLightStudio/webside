import { describe, expect, it } from 'vitest'
import { badgeTextForUrl, daysBefore, formatBadgeCount, formatMediaTime, groupMemosByDay, noteOpenUrl } from '../src/pageNotes'
import type { PageMemo } from '../src/types'

function memo(overrides: Partial<PageMemo> = {}): PageMemo {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    note: '여기 설명이 핵심',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides
  }
}

describe('note formatting', () => {
  it('formats a playback position', () => {
    expect(formatMediaTime(0)).toBe('0:00')
    expect(formatMediaTime(754)).toBe('12:34')
    expect(formatMediaTime(3723.9)).toBe('1:02:03')
  })

  it('formats the toolbar badge', () => {
    expect(formatBadgeCount(0)).toBe('')
    expect(formatBadgeCount(3)).toBe('3')
    expect(formatBadgeCount(250)).toBe('99+')
  })
})

describe('badge count for the page in view', () => {
  const memos = [
    memo({ id: 'a', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30s' }),
    memo({ id: 'b', url: 'https://youtu.be/dQw4w9WgXcQ' }),
    memo({ id: 'c', url: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' })
  ]

  it('counts memos of the same page, whatever form its address has', () => {
    expect(badgeTextForUrl(memos, 'https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=999s')).toBe('2')
  })

  it('is empty for a page without memos or without an address', () => {
    expect(badgeTextForUrl(memos, 'https://example.com/')).toBe('')
    expect(badgeTextForUrl(memos, undefined)).toBe('')
    expect(badgeTextForUrl([], 'https://example.com/')).toBe('')
  })

  it('caps at 99+', () => {
    const many = Array.from({ length: 120 }, (_, index) => memo({ id: `m${index}`, url: 'https://example.com/a' }))
    expect(badgeTextForUrl(many, 'https://example.com/a')).toBe('99+')
  })
})

describe('noteOpenUrl', () => {
  it('reopens a YouTube memo at the noted moment and other pages as they were', () => {
    expect(noteOpenUrl(memo({ url: 'https://youtu.be/dQw4w9WgXcQ?si=abc', mediaTimeSeconds: 754.6 }))).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=754s')
    expect(noteOpenUrl(memo({ url: 'https://example.com/a?utm_source=x#part', mediaTimeSeconds: 10 }))).toBe('https://example.com/a?utm_source=x#part')
    expect(noteOpenUrl(memo({ url: 'https://example.com/a' }))).toBe('https://example.com/a')
  })
})

describe('memo timeline grouping', () => {
  it('lists memos oldest first and splits them by local day', () => {
    const first = memo({ id: 'a', createdAt: new Date(2026, 11, 3, 23, 50).toISOString() })
    const second = memo({ id: 'b', createdAt: new Date(2026, 11, 4, 0, 10).toISOString() })
    const third = memo({ id: 'c', createdAt: new Date(2026, 11, 4, 14, 0).toISOString() })
    const days = groupMemosByDay([third, first, second])
    expect(days.map((day) => day.memos.map((item) => item.id))).toEqual([['a'], ['b', 'c']])
    expect(days[0]?.day).toEqual(new Date(2026, 11, 3))
  })

  it('breaks ties by id and returns nothing for no memos', () => {
    const at = '2026-12-01T10:00:00.000Z'
    expect(groupMemosByDay([memo({ id: 'b', createdAt: at }), memo({ id: 'a', createdAt: at })])[0]?.memos.map((item) => item.id)).toEqual(['a', 'b'])
    expect(groupMemosByDay([])).toEqual([])
  })

  it('counts calendar days, not 24-hour spans', () => {
    const now = new Date(2026, 11, 4, 0, 5)
    expect(daysBefore(new Date(2026, 11, 4), now)).toBe(0)
    expect(daysBefore(new Date(2026, 11, 3), now)).toBe(1)
    expect(daysBefore(new Date(2026, 10, 30), now)).toBe(4)
  })
})
