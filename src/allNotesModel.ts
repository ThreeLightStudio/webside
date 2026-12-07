import { normalizeUrl } from './normalizeUrl'
import { pageHostLabel } from './pageRules'
import { filterThoughtsForCopy, getThoughtCopyRange } from './thoughtExport'
import type { ThoughtCopyRange } from './thoughtExport'
import type { PageMemo } from './types'

/** One page inside one day: its memos in the order they were written. */
export type PageGroup = {
  /** `normalizeUrl` of the page; the same page in another address form lands here too. */
  key: string
  /** Address to open: the newest memo's. */
  url: string
  /** Title of the newest memo that has one. */
  title?: string
  host: string
  /** Oldest first, as on the capture screen. */
  memos: PageMemo[]
}

export type DayGroup = {
  /** Local midnight, as a stable key. */
  key: number
  day: Date
  pages: PageGroup[]
}

function createdTime(memo: PageMemo): number {
  const time = new Date(memo.createdAt).getTime()
  return Number.isNaN(time) ? 0 : time
}

function startOfDay(time: number): number {
  const value = new Date(time)
  return new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
}

/**
 * Days newest first; inside a day, pages by their newest memo (newest first);
 * inside a page, memos oldest first.
 */
export function groupByDayAndPage(memos: PageMemo[]): DayGroup[] {
  const newestFirst = [...memos].sort((a, b) => createdTime(b) - createdTime(a) || b.id.localeCompare(a.id))
  const days = new Map<number, { day: Date; pages: Map<string, PageGroup> }>()
  for (const memo of newestFirst) {
    const dayKey = startOfDay(createdTime(memo))
    let day = days.get(dayKey)
    if (!day) {
      day = { day: new Date(dayKey), pages: new Map() }
      days.set(dayKey, day)
    }
    const key = normalizeUrl(memo.url)
    let page = day.pages.get(key)
    if (!page) {
      page = { key, url: memo.url, host: pageHostLabel(memo.url), memos: [] }
      day.pages.set(key, page)
    }
    // Newest first here, so the first title seen is the newest.
    if (page.title === undefined && memo.title?.trim()) page.title = memo.title.trim()
    page.memos.push(memo)
  }
  // Maps keep insertion order: newest day, and newest page within it, come first.
  return [...days.entries()].map(([key, { day, pages }]) => ({
    key,
    day,
    pages: [...pages.values()].map((page) => ({ ...page, memos: page.memos.reverse() }))
  }))
}

/** The search text as it is matched: surrounding blanks do not count. */
export function normalizeQuery(query: string): string {
  return query.trim()
}

function includesFolded(text: string | undefined, folded: string): boolean {
  return text !== undefined && text.toLowerCase().includes(folded)
}

/** Note, quote, page title or address contains the text, ignoring case. An empty query matches everything. */
export function memoMatches(memo: PageMemo, query: string): boolean {
  const folded = normalizeQuery(query).toLowerCase()
  if (folded === '') return true
  return includesFolded(memo.note, folded) || includesFolded(memo.selectedText, folded) || includesFolded(memo.title, folded) || includesFolded(memo.url, folded)
    // A picked image is found by its title and the text it held, which the list does not show.
    || includesFolded(memo.capture?.title, folded) || includesFolded(memo.capture?.element?.text, folded)
}

/** `keepId` stays in the result whatever the query says (the memo being edited must not vanish). */
export function filterMemos(memos: PageMemo[], query: string, keepId?: string): PageMemo[] {
  if (normalizeQuery(query) === '') return memos
  return memos.filter((memo) => memo.id === keepId || memoMatches(memo, query))
}

export type TextSegment = { text: string; match: boolean }

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Splits the text where the query occurs (case-insensitive) so the matches can be marked. */
export function highlightSegments(text: string, query: string): TextSegment[] {
  const needle = normalizeQuery(query)
  if (needle === '' || text === '') return [{ text, match: false }]
  const pattern = new RegExp(escapeRegExp(needle), 'gi')
  const segments: TextSegment[] = []
  let last = 0
  for (const found of text.matchAll(pattern)) {
    const start = found.index
    if (start > last) segments.push({ text: text.slice(last, start), match: false })
    segments.push({ text: found[0], match: true })
    last = start + found[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), match: false })
  return segments.length > 0 ? segments : [{ text, match: false }]
}

export type MemoCounts = { notes: number; pages: number }

/** Memos, and how many distinct pages they are on (address forms of one page count once). */
export function countMemos(memos: PageMemo[]): MemoCounts {
  return { notes: memos.length, pages: new Set(memos.map((memo) => normalizeUrl(memo.url))).size }
}

export type PresetRange = Exclude<ThoughtCopyRange, 'custom'>

/** How many memos each copy range would take. */
export function countByRange(memos: PageMemo[], now: Date): Record<PresetRange, number> {
  const count = (range: PresetRange) => {
    const resolved = getThoughtCopyRange(range, now)
    return 'error' in resolved ? 0 : filterThoughtsForCopy(memos, resolved).length
  }
  return { today: count('today'), week: count('week'), month: count('month'), all: count('all') }
}

/** "2026-12-04" in local time, the value of a date input. */
export function toDateInputValue(value: Date): string {
  const pad = (number: number) => String(number).padStart(2, '0')
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}
