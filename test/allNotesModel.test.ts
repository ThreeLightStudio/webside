import { describe, expect, it } from 'vitest'
import { countByRange, countMemos, filterMemos, groupByDayAndPage, highlightSegments, memoMatches, toDateInputValue } from '../src/allNotesModel'
import type { PageMemo } from '../src/types'

function memo(id: string, createdAt: string, extra: Partial<PageMemo> = {}): PageMemo {
  return { id, url: 'https://example.com/a', note: `note ${id}`, createdAt, ...extra }
}

const local = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()

describe('groupByDayAndPage', () => {
  it('orders days newest first, pages by newest memo, memos oldest first', () => {
    const groups = groupByDayAndPage([
      memo('old', local(2, 9)),
      memo('a1', local(3, 14, 14), { url: 'https://a.test/x', title: 'A' }),
      memo('b1', local(3, 10, 5), { url: 'https://b.test/y', title: 'B' }),
      memo('a2', local(3, 14, 30), { url: 'https://a.test/x', title: 'A' })
    ])
    expect(groups.map((group) => group.day.getDate())).toEqual([3, 2])
    expect(groups[0]!.pages.map((page) => page.title)).toEqual(['A', 'B'])
    expect(groups[0]!.pages[0]!.memos.map((item) => item.id)).toEqual(['a1', 'a2'])
    expect(groups[0]!.pages[0]!.host).toBe('a.test')
  })

  it('groups address forms of one page together, within a day only', () => {
    const groups = groupByDayAndPage([
      memo('1', local(3, 9), { url: 'https://example.com/p?utm_source=x' }),
      memo('2', local(3, 10), { url: 'https://example.com/p' }),
      memo('3', local(2, 10), { url: 'https://example.com/p' })
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0]!.pages).toHaveLength(1)
    expect(groups[0]!.pages[0]!.memos).toHaveLength(2)
    expect(groups[1]!.pages[0]!.memos).toHaveLength(1)
  })

  it('takes the newest title and address of a page', () => {
    const [day] = groupByDayAndPage([
      memo('1', local(3, 9), { title: 'Old title' }),
      memo('2', local(3, 10), { title: 'New title', url: 'https://example.com/a?utm_medium=y' })
    ])
    expect(day!.pages[0]!.title).toBe('New title')
    expect(day!.pages[0]!.url).toBe('https://example.com/a?utm_medium=y')
  })

  it('returns nothing for no memos', () => {
    expect(groupByDayAndPage([])).toEqual([])
  })
})

describe('search', () => {
  const item = memo('1', local(3, 9), { note: 'Offline First', selectedText: '기기에 먼저 쓴다', title: '발표 영상', url: 'https://Video.example.com/watch?v=1' })

  it('matches note, quote, title and address, ignoring case', () => {
    expect(memoMatches(item, 'offline')).toBe(true)
    expect(memoMatches(item, '먼저 쓴')).toBe(true)
    expect(memoMatches(item, '발표')).toBe(true)
    expect(memoMatches(item, 'video.EXAMPLE')).toBe(true)
    expect(memoMatches(item, '동기화')).toBe(false)
  })

  it('treats an empty or blank query as no filter', () => {
    expect(memoMatches(item, '')).toBe(true)
    expect(memoMatches(item, '   ')).toBe(true)
    const list = [item]
    expect(filterMemos(list, ' ')).toBe(list)
  })

  it('keeps the memo being edited', () => {
    const other = memo('2', local(3, 10))
    expect(filterMemos([item, other], 'zzz', '2')).toEqual([other])
  })
})

describe('highlightSegments', () => {
  it('splits around every match and keeps the original case', () => {
    expect(highlightSegments('Hello hello', 'HELLO')).toEqual([
      { text: 'Hello', match: true },
      { text: ' ', match: false },
      { text: 'hello', match: true }
    ])
  })

  it('works with Korean text', () => {
    expect(highlightSegments('오프라인 우선 앱 설계 · 발표 영상', '발표')).toEqual([
      { text: '오프라인 우선 앱 설계 · ', match: false },
      { text: '발표', match: true },
      { text: ' 영상', match: false }
    ])
  })

  it('does not treat regex characters as a pattern', () => {
    expect(highlightSegments('a.b a+b (x) [y]', '.')).toEqual([
      { text: 'a', match: false },
      { text: '.', match: true },
      { text: 'b a+b (x) [y]', match: false }
    ])
    expect(highlightSegments('f(x) [y]*', '(x) [y]*')).toEqual([
      { text: 'f', match: false },
      { text: '(x) [y]*', match: true }
    ])
  })

  it('returns the text whole when nothing matches or the query is empty', () => {
    expect(highlightSegments('abc', 'z')).toEqual([{ text: 'abc', match: false }])
    expect(highlightSegments('abc', '')).toEqual([{ text: 'abc', match: false }])
    expect(highlightSegments('', 'a')).toEqual([{ text: '', match: false }])
  })
})

describe('counts', () => {
  it('counts memos and distinct pages, address forms of a page once', () => {
    expect(countMemos([
      memo('1', local(3, 9), { url: 'https://example.com/p?utm_source=x' }),
      memo('2', local(3, 10), { url: 'https://example.com/p' }),
      memo('3', local(2, 10), { url: 'https://other.test/' })
    ])).toEqual({ notes: 3, pages: 2 })
    expect(countMemos([])).toEqual({ notes: 0, pages: 0 })
  })

  it('counts memos per copy range', () => {
    const now = new Date(2026, 11, 9, 12) // Wednesday
    const counts = countByRange([
      memo('today', local(9, 8)),
      memo('monday', local(7, 8)),
      memo('lastweek', local(2, 8)),
      memo('november', new Date(2026, 10, 20, 8).toISOString())
    ], now)
    expect(counts).toEqual({ today: 1, week: 2, month: 3, all: 4 })
  })

  it('formats a date input value in local time', () => {
    expect(toDateInputValue(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})
