import { createI18n } from './i18n'
import type { Locale, Translate } from './i18n'
import type { PageMemo } from './types'

export type ThoughtCopyRange = 'today' | 'week' | 'month' | 'custom' | 'all'

export type ThoughtDateRange = {
  start?: Date
  end?: Date
  label: string
}

function isValidDate(value: Date) {
  return !Number.isNaN(value.getTime())
}

function startOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate())
}

function endOfDay(value: Date) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999)
}

function parseCalendarDate(value: string, edge: 'start' | 'end') {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  const [, year, month, day] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  if (date.getFullYear() !== Number(year) || date.getMonth() !== Number(month) - 1 || date.getDate() !== Number(day)) return undefined
  return edge === 'start' ? startOfDay(date) : endOfDay(date)
}

export function getThoughtCopyRange(
  range: ThoughtCopyRange,
  now = new Date(),
  customStart = '',
  customEnd = '',
  locale: Locale = 'ko'
): ThoughtDateRange | { error: string } {
  const { t, formatDate } = createI18n(locale)
  if (range === 'all') return { label: t('copy.rangeAll') }

  if (range === 'custom') {
    const start = parseCalendarDate(customStart, 'start')
    const end = parseCalendarDate(customEnd, 'end')
    if (!start || !end) return { error: t('copy.datesRequired') }
    if (start > end) return { error: t('copy.dateOrder') }
    return { start, end, label: t('copy.rangeCustom', { start: formatDate(start, { dateStyle: 'long' }), end: formatDate(end, { dateStyle: 'long' }) }) }
  }

  const today = startOfDay(now)
  if (range === 'today') return { start: today, end: endOfDay(now), label: t('copy.rangeToday', { date: formatDate(now, { dateStyle: 'long' }) }) }

  if (range === 'week') {
    const weekStart = new Date(today)
    weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7))
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekStart.getDate() + 6)
    return { start: weekStart, end: endOfDay(weekEnd), label: t('copy.rangeWeek', { start: formatDate(weekStart, { dateStyle: 'long' }), end: formatDate(weekEnd, { dateStyle: 'long' }) }) }
  }

  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return { start: monthStart, end: endOfDay(monthEnd), label: t('copy.rangeMonth', { year: now.getFullYear(), month: now.getMonth() + 1 }) }
}

export function filterThoughtsForCopy(memos: PageMemo[], range: ThoughtDateRange) {
  return memos
    .filter((memo) => {
      const recordedAt = new Date(memo.createdAt)
      if (!isValidDate(recordedAt)) return false
      return (!range.start || recordedAt >= range.start) && (!range.end || recordedAt <= range.end)
    })
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
}

export type ClipboardFormatOptions = {
  /** IANA time zone the times are shown in; defaults to this computer's. */
  timeZone?: string
  /** The moment used to work out the UTC offset (it differs with daylight saving). */
  now?: Date
}

/** "Time zone: GMT+9 (Asia/Seoul)" — so pasted memo times can be read without guessing. */
export function formatTimeZoneLine(locale: Locale = 'ko', options: ClipboardFormatOptions = {}) {
  const { t } = createI18n(locale)
  const now = options.now ?? new Date()
  let zone = options.timeZone ?? ''
  let offset = 'GMT'
  try {
    const formatter = new Intl.DateTimeFormat('en-US', { ...(zone ? { timeZone: zone } : {}), timeZoneName: 'shortOffset' })
    offset = formatter.formatToParts(now).find((part) => part.type === 'timeZoneName')?.value ?? offset
    zone = zone || formatter.resolvedOptions().timeZone
  } catch {
    // An unknown zone name still gets printed; only the offset is lost.
  }
  return t('clipboard.timeZone', { value: zone ? `${offset} (${zone})` : offset })
}

function localTime(memo: PageMemo, formatDate: (value: Date, options: Intl.DateTimeFormatOptions) => string, options: ClipboardFormatOptions) {
  return formatDate(new Date(memo.createdAt), { dateStyle: 'medium', timeStyle: 'short', ...(options.timeZone ? { timeZone: options.timeZone } : {}) })
}

/** An image cannot go into plain text: it stands as one line naming what was picked. */
function quoteLines(memo: PageMemo, t: Translate) {
  const image = memo.capture ? [`> ${t('picker.clipboardImage', { title: memo.capture.title })}`] : []
  const text = memo.selectedText?.trim()
    ? memo.selectedText.trim().split(/\r?\n/).map((line) => line.trim() ? `> ${line}` : '>')
    : []
  return [...image, ...text]
}

export function formatThoughtsForClipboard(memos: PageMemo[], label: string, locale: Locale = 'ko', options: ClipboardFormatOptions = {}) {
  const { t, formatDate } = createI18n(locale)
  const heading = [t('clipboard.title'), t('clipboard.range', { label }), t('clipboard.count', { count: memos.length }), formatTimeZoneLine(locale, options)].join('\n')
  if (memos.length === 0) return `${heading}\n\n${t('clipboard.empty')}`

  const entries = memos.map((memo) => {
    const source = [memo.title ? t('clipboard.source', { title: memo.title }) : '', t('clipboard.url', { url: memo.url })]
    return ['---', localTime(memo, formatDate, options), ...quoteLines(memo, t), ...(memo.note ? [memo.note] : []), ...source].join('\n')
  })
  return [heading, ...entries].join('\n\n')
}

function recordedTime(memo: PageMemo) {
  const time = new Date(memo.createdAt).getTime()
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
}

/**
 * Plain text for pasting the memos of one page somewhere else: the page once at
 * the top, then the memos in the order they were written. Quotes are prefixed
 * with "> " on every line.
 */
export function formatPageNotesForClipboard(
  memos: PageMemo[],
  page: { title?: string; url: string },
  locale: Locale = 'ko',
  options: ClipboardFormatOptions = {}
) {
  const { t, formatDate } = createI18n(locale)
  const title = page.title?.trim()
  const heading = [
    t('clipboard.title'),
    ...(title ? [t('clipboard.page', { title })] : []),
    t('clipboard.url', { url: page.url }),
    t('clipboard.count', { count: memos.length }),
    formatTimeZoneLine(locale, options)
  ].join('\n')
  if (memos.length === 0) return `${heading}\n\n${t('clipboard.pageEmpty')}`

  const entries = [...memos]
    .sort((a, b) => recordedTime(a) - recordedTime(b) || a.id.localeCompare(b.id))
    .map((memo) => {
      const time = localTime(memo, formatDate, options)
      return ['---', time, ...quoteLines(memo, t), ...(memo.note ? [memo.note] : [])].join('\n')
    })
  return [heading, ...entries].join('\n\n')
}

export async function copyTextToClipboard(text: string, locale: Locale = 'ko') {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.append(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  if (!copied) throw new Error(createI18n(locale).t('clipboard.error'))
}
