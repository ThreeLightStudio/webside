import { ArrowLeft, Check, Search, Undo2, X } from 'lucide-react'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { countByRange, countMemos, filterMemos, groupByDayAndPage, normalizeQuery } from '../allNotesModel'
import type { PresetRange } from '../allNotesModel'
import { getActiveTab, jumpToSpot, openPage } from '../chromeApi'
import { normalizeUrl } from '../normalizeUrl'
import { jumpNotice, spotOf } from '../memoSpot'
import type { MemoSpot } from '../memoSpot'
import { urlAtQuote } from '../textFragment'
import { Highlight } from './allNotes/Highlight'
import { CopyMenu } from './allNotes/CopyMenu'
import { NoteRow, openButtonId } from './allNotes/NoteRow'
import './allNotes/allNotes.css'
import { daysBefore } from '../pageNotes'
import { currentSaveShortcutLabel } from '../shortcut'
import { putMemo, removeMemo, updateMemoNote } from '../store/memoStore'
import { copyTextToClipboard, filterThoughtsForCopy, formatPageNotesForClipboard, formatThoughtsForClipboard, getThoughtCopyRange } from '../thoughtExport'
import type { ThoughtCopyRange } from '../thoughtExport'
import type { PageMemo } from '../types'
import { isUndoOpen, startUndo } from '../undoWindow'
import type { PendingUndo } from '../undoWindow'
import { EmptyState, HeaderStatus, IconButton, Notice } from '../ui'
import type { ScreenProps } from './types'

const COPIED_VISIBLE_MS = 3000
const ERROR_VISIBLE_MS = 6000

export function AllNotesScreen({ kv, memos, refreshMemos, i18n, navigate }: ScreenProps) {
  const { t, locale, formatDate } = i18n
  const shortcut = currentSaveShortcutLabel()
  const searchRef = useRef<HTMLInputElement>(null)

  const [query, setQuery] = useState('')
  // Typing stays instant; the list catches up when the browser has time.
  const deferredQuery = useDeferredValue(query)
  const [editingId, setEditingId] = useState<string | undefined>(undefined)
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | undefined>(undefined)
  const [copiedCount, setCopiedCount] = useState<number | undefined>(undefined)
  const [error, setError] = useState<string | undefined>(undefined)

  useEffect(() => {
    if (copiedCount === undefined) return
    const timer = setTimeout(() => setCopiedCount(undefined), COPIED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [copiedCount])

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(() => setError(undefined), ERROR_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [error])

  useEffect(() => {
    if (!pendingUndo) return
    const timer = setTimeout(() => setPendingUndo(undefined), Math.max(0, pendingUndo.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [pendingUndo])

  const needle = normalizeQuery(deferredQuery)
  const visible = useMemo(() => filterMemos(memos, deferredQuery, editingId), [memos, deferredQuery, editingId])
  const days = useMemo(() => groupByDayAndPage(visible), [visible])
  const counts = useMemo(() => countMemos(visible), [visible])
  const rangeCounts = useMemo(() => countByRange(memos, new Date()), [memos])

  const focusOpenButton = useCallback((id: string) => {
    requestAnimationFrame(() => document.getElementById(openButtonId(id))?.focus())
  }, [])

  const open = useCallback(async (url: string, spot?: MemoSpot) => {
    if (!(await openPage(url, spot))) setError(t('allNotes.openFailed'))
  }, [t])

  // A memo of the page in view goes to its spot there; any other opens its page, at the quote (or its spot where site access allows).
  const openMemo = useCallback((memo: PageMemo) => {
    void (async () => {
      const spot = spotOf(memo)
      const tab = spot ? await getActiveTab().catch(() => undefined) : undefined
      if (spot && tab && normalizeUrl(tab.url) === normalizeUrl(memo.url)) {
        const outcome = await jumpToSpot(tab.tabId, spot)
        if (outcome) {
          const notice = jumpNotice(outcome)
          if (notice) setError(t(`jump.${notice}`))
          return
        }
      }
      const targetUrl = urlAtQuote(memo.url, memo.selectedText, memo.position)
      await open(targetUrl, targetUrl === memo.url ? spot : undefined)
    })()
  }, [open, t])

  const copyMemo = useCallback(async (memo: PageMemo) => {
    try {
      await copyTextToClipboard(formatPageNotesForClipboard([memo], { ...(memo.title ? { title: memo.title } : {}), url: memo.url }, locale), locale)
      setCopiedCount(1)
    } catch {
      setError(t('allNotes.copyError'))
    }
  }, [locale, t])

  const copyRange = useCallback(async (range: PresetRange | 'custom', start: string, end: string): Promise<string | undefined> => {
    const resolved = getThoughtCopyRange(range as ThoughtCopyRange, new Date(), start, end, locale)
    if ('error' in resolved) return resolved.error
    const list = filterThoughtsForCopy(memos, resolved)
    if (list.length === 0) return t('clipboard.empty')
    try {
      await copyTextToClipboard(formatThoughtsForClipboard(list, resolved.label, locale), locale)
      setCopiedCount(list.length)
    } catch {
      setError(t('allNotes.copyError'))
    }
    return undefined
  }, [locale, memos, t])

  // Unsaved text in an open editor is not thrown away by starting another edit:
  // the open editor gets the focus back instead, to be saved or cancelled first.
  const editingIdRef = useRef<string | undefined>(undefined)
  editingIdRef.current = editingId
  const editDirtyRef = useRef(false)
  const setEditDirty = useCallback((dirty: boolean) => { editDirtyRef.current = dirty }, [])
  const startEdit = useCallback((memo: PageMemo) => {
    const open = editingIdRef.current
    if (open !== undefined && open !== memo.id && editDirtyRef.current) {
      document.querySelector<HTMLTextAreaElement>('.ws-an-memo--editing textarea')?.focus()
      return
    }
    setEditingId(memo.id)
  }, [])

  const cancelEdit = useCallback((memo: PageMemo) => {
    setEditingId(undefined)
    focusOpenButton(memo.id)
  }, [focusOpenButton])

  const saveEdit = useCallback(async (memo: PageMemo, note: string) => {
    if (note.trim() === memo.note) {
      // Nothing changed: leave the memo, and its "edited" mark, alone.
      setEditingId(undefined)
      focusOpenButton(memo.id)
      return true
    }
    try {
      await updateMemoNote(kv, memo.id, note, new Date())
    } catch {
      // The editor stays open with what was typed.
      return false
    }
    setEditingId(undefined)
    focusOpenButton(memo.id)
    await refreshMemos().catch(() => {})
    return true
  }, [focusOpenButton, kv, refreshMemos])

  const deleteMemo = useCallback(async (memo: PageMemo) => {
    try {
      const removed = await removeMemo(kv, memo.id)
      if (!removed) return
      setEditingId((current) => (current === memo.id ? undefined : current))
      // A second delete replaces the bar: only the latest one can be undone.
      setPendingUndo(startUndo(removed, Date.now()))
      await refreshMemos()
    } catch {
      setError(t('allNotes.deleteError'))
    }
  }, [kv, refreshMemos, t])

  const undoDelete = useCallback(async () => {
    const pending = pendingUndo
    if (!isUndoOpen(pending, Date.now())) return
    try {
      await putMemo(kv, pending.memo)
      setPendingUndo(undefined)
      await refreshMemos()
    } catch {
      setError(t('allNotes.undoError'))
    }
  }, [kv, pendingUndo, refreshMemos, t])

  const rowText = useMemo(() => ({
    openPage: t('allNotes.openPage'),
    more: t('note.moreActions'),
    menuOpen: t('allNotes.menuOpen'),
    menuCopy: t('allNotes.menuCopy'),
    menuEdit: t('allNotes.menuEdit'),
    menuDelete: t('allNotes.menuDelete'),
    menuViewImage: t('picker.openLarge'),
    imageMissing: t('picker.imageMissing'),
    pagesLabel: (count: number) => t('picker.fullPagePages', { count }),
    editLabel: t('allNotes.editLabel'),
    editHint: t('allNotes.editHint', { shortcut }),
    editKeepTime: t('allNotes.editKeepTime'),
    showMore: t('note.showMore'),
    showLess: t('note.showLess'),
    editCancel: t('allNotes.editCancel'),
    editSave: t('allNotes.editSave'),
    editError: t('allNotes.editError')
  }), [shortcut, t])

  const copyLabels = useMemo(() => ({
    button: t('allNotes.copy'),
    menu: t('allNotes.copyMenu'),
    today: t('allNotes.copyToday'),
    week: t('allNotes.copyWeek'),
    month: t('allNotes.copyMonth'),
    all: t('allNotes.copyAll'),
    count: (count: number) => t('allNotes.copyCount', { count }),
    custom: t('allNotes.copyCustom'),
    start: t('allNotes.copyStart'),
    end: t('allNotes.copyEnd'),
    submit: t('allNotes.copyCustomSubmit')
  }), [t])

  const noteCount = (count: number) => t(count === 1 ? 'allNotes.notesCountOne' : 'allNotes.notesCount', { count })
  const pageCount = (count: number) => t(count === 1 ? 'allNotes.pagesCountOne' : 'allNotes.pagesCount', { count })
  const summary = memos.length === 0 ? t('allNotes.summaryNone')
    : visible.length === 0 ? t('allNotes.summaryNoMatch', { query: needle })
    : needle ? t('allNotes.summaryFound', { query: needle, notes: noteCount(counts.notes), pages: pageCount(counts.pages) })
    : t('allNotes.summary', { notes: noteCount(counts.notes), pages: pageCount(counts.pages) })

  const dayLabel = (day: Date) => {
    const diff = daysBefore(day, new Date())
    if (diff === 0) return t('time.today')
    if (diff === 1) return t('time.yesterday')
    return formatDate(day, { dateStyle: 'long' })
  }
  const timeOf = (memo: PageMemo) => formatDate(new Date(memo.createdAt), { timeStyle: 'short' })

  const copyControl = memos.length === 0 ? null : copiedCount !== undefined ? (
    <HeaderStatus icon={<Check size={13} strokeWidth={2.5} aria-hidden="true" />}>
      {t(copiedCount === 1 ? 'allNotes.copiedOne' : 'allNotes.copied', { count: copiedCount })}
    </HeaderStatus>
  ) : visible.length === 0 ? null : (
    <CopyMenu counts={rangeCounts} labels={copyLabels} onCopy={copyRange} />
  )

  const clearSearch = () => {
    setQuery('')
    searchRef.current?.focus()
  }

  return (
    <div className="ws-screen ws-an">
      <header className="ws-header ws-an__header">
        <div className="ws-header__row">
          <IconButton label={t('nav.backToCapture')} icon={<ArrowLeft size={18} aria-hidden="true" />} onClick={() => navigate('capture')} />
          <h1 className="ws-an__title">{t('allNotes.title')}</h1>
        </div>
        <div className="ws-header__row ws-header__row--sub ws-an__sub">
          <span className="ws-header__subtitle" aria-live="polite">{summary}</span>
          {copyControl}
        </div>
      </header>
      <div className="ws-an__search">
        <label className="ws-an__field">
          <span className="ws-sr-only">{t('allNotes.searchLabel')}</span>
          <Search size={16} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="ws-an__input"
            value={query}
            placeholder={t('allNotes.searchPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query ? (
            <IconButton label={t('allNotes.searchClear')} size="sm" icon={<X size={15} aria-hidden="true" />} onClick={clearSearch} />
          ) : null}
        </label>
      </div>
      {error ? <Notice tone="error" className="ws-an__notice">{error}</Notice> : null}
      {memos.length === 0 ? (
        <EmptyState title={t('allNotes.emptyTitle')}>{t('allNotes.emptyBody')}</EmptyState>
      ) : visible.length === 0 ? (
        <EmptyState title={t('allNotes.noMatchTitle')}>{t('allNotes.noMatchBody')}</EmptyState>
      ) : (
        <div className="ws-an__scroll">
          {days.map((day) => (
            <section key={day.key} className="ws-an__day" aria-labelledby={`ws-an-day-${day.key}`}>
              <h2 id={`ws-an-day-${day.key}`} className="ws-an__day-title">{dayLabel(day.day)}</h2>
              <ol className="ws-an__pages">
                {day.pages.map((page) => (
                  <li key={page.key} className="ws-an__page">
                    <h3 className="ws-an__page-heading">
                      <button type="button" className="ws-an__page-button" title={t('allNotes.openPage')} onClick={() => { void open(page.url) }}>
                        <span className="ws-an__page-text">
                          <strong className="ws-an__page-title"><Highlight text={page.title ?? page.host} query={deferredQuery} /></strong>
                          {page.title ? <span className="ws-an__page-host"><Highlight text={page.host} query={deferredQuery} /></span> : null}
                        </span>
                        <span className="ws-an__page-icon" aria-hidden="true"><OpenIcon /></span>
                      </button>
                    </h3>
                    <ol className="ws-an__memos">
                      {page.memos.map((memo) => (
                        <NoteRow
                          key={memo.id}
                          memo={memo}
                          query={deferredQuery}
                          time={timeOf(memo)}
                          text={rowText}
                          editing={editingId === memo.id}
                          onOpen={openMemo}
                          onCopy={copyMemo}
                          onStartEdit={startEdit}
                          onEditDirtyChange={setEditDirty}
                          onDelete={deleteMemo}
                          onCancelEdit={cancelEdit}
                          onSaveEdit={saveEdit}
                        />
                      ))}
                    </ol>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
      {pendingUndo ? (
        <div className="ws-an__undo">
          <Notice tone="undo" action={{ label: t('allNotes.undo'), icon: <Undo2 size={14} aria-hidden="true" />, onClick: () => { void undoDelete() } }}>
            {t('allNotes.deleted')}
          </Notice>
        </div>
      ) : null}
    </div>
  )
}

/** The small "opens elsewhere" arrow at the end of a page heading. */
function OpenIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 7h10v10" />
      <path d="M7 17 17 7" />
    </svg>
  )
}
