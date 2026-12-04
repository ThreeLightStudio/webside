import { normalizeUrl } from './normalizeUrl'
import { memosForUrl } from './store/memoStore'
import type { PageMemo } from './types'

/** 754 → "12:34", 3723 → "1:02:03". */
export function formatMediaTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

export function formatBadgeCount(count: number): string {
  if (count <= 0) return ''
  return count > 99 ? '99+' : String(count)
}

/** The toolbar badge for a page: how many memos were written on it. */
export function badgeTextForUrl(memos: PageMemo[], url: string | undefined): string {
  return url ? formatBadgeCount(memosForUrl(memos, url).length) : ''
}

/**
 * Where to go back to for a memo. A YouTube memo with a playback position
 * reopens the video at that moment.
 */
export function noteOpenUrl(memo: Pick<PageMemo, 'url' | 'mediaTimeSeconds'>): string {
  const normalized = normalizeUrl(memo.url)
  if (memo.mediaTimeSeconds !== undefined && normalized.startsWith('https://www.youtube.com/watch?v=')) {
    return `${normalized}&t=${Math.floor(memo.mediaTimeSeconds)}s`
  }
  return memo.url
}

export type MemoDay = {
  /** Local midnight of the day. */
  day: Date
  memos: PageMemo[]
}

function startOfDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

function createdTime(memo: PageMemo): number {
  const time = new Date(memo.createdAt).getTime()
  return Number.isNaN(time) ? 0 : time
}

/** Memos in the order they were written (oldest first), split by local calendar day. */
export function groupMemosByDay(memos: PageMemo[]): MemoDay[] {
  const sorted = [...memos].sort((left, right) => createdTime(left) - createdTime(right) || left.id.localeCompare(right.id))
  const days: MemoDay[] = []
  for (const memo of sorted) {
    const day = startOfDay(new Date(createdTime(memo)))
    const last = days[days.length - 1]
    if (last && last.day.getTime() === day.getTime()) last.memos.push(memo)
    else days.push({ day, memos: [memo] })
  }
  return days
}

/** How many calendar days before `now` the day is: 0 today, 1 yesterday. */
export function daysBefore(day: Date, now: Date): number {
  return Math.round((startOfDay(now).getTime() - startOfDay(day).getTime()) / 86_400_000)
}
