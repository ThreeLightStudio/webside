import { ArrowRight, Check, ChevronDown, Copy, Crosshair, ExternalLink, FileDown, Lock, RotateCcw, Search, Settings, Sparkles, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ClipboardEvent } from 'react'
import { jumpToSpot, openChromeShortcutsPage, openGuidePage, openPage, requestSiteAccess } from '../chromeApi'
import { jumpNotice, spotOf } from '../memoSpot'
import { normalizeUrl } from '../normalizeUrl'
import {
  dismissGuideBanner,
  GUIDE_NOTICE_KEY,
  markGuideRead,
  shouldShowGuideBanner
} from '../onboardingModel'
import type { GuideNoticeState } from '../onboardingModel'
import { daysBefore, groupMemosByDay } from '../pageNotes'
import { canCaptureOnUrl, isGuideUrl, pageHostLabel } from '../pageRules'
import { CaptureQuote } from '../picker/CaptureImage'
import { PickPreview } from '../picker/PickPreview'
import { openViewer, pastedImageFromClipboard } from '../picker/picker'
import { captureImageEntries } from '../picker/types'
import { usePicker } from '../picker/usePicker'
import { currentPlatform, shortcutLabels } from '../settingsModel'
import { formatKeysText } from '../shortcutsModel'
import { currentSaveShortcutLabel } from '../shortcut'
import { hasQuote, memosForUrl, putMemo, removeMemo, updateMemoNote } from '../store/memoStore'
import { loadGuideNotice, saveGuideNotice } from '../store/settingsStore'
import { urlAtQuote } from '../textFragment'
import { copyTextToClipboard, formatPageNotesForClipboard } from '../thoughtExport'
import type { PageMemo } from '../types'
import { isUndoOpen, startUndo } from '../undoWindow'
import type { PendingUndo } from '../undoWindow'
import { Button, Composer, EditingBar, EmptyState, HeaderSkeleton, HeaderStatus, HintTip, IconButton, MemoRow, Notice, PageHeader, QuoteAttachment, TermHelp } from '../ui'
import type { TermHelpProps } from '../ui'
import type { MenuItem } from '../ui'
import type { ScreenProps } from './types'
import { useNoteDraft } from './useNoteDraft'
import { usePagePreview } from './usePagePreview'

/** As long as the undo bar stays. */
const JUMP_NOTE_VISIBLE_MS = 5000

const TERM_MARK = /\[\[(.+?)\]\]/

/** Hint strings mark the word that explains itself as `[[word]]`. */
function plainHint(text: string): string {
  return text.replace(TERM_MARK, '$1')
}

function hintWithHelp(text: string, help: string, extra?: Pick<TermHelpProps, 'more' | 'action'>) {
  const match = TERM_MARK.exec(text)
  if (!match) return text
  return <>{text.slice(0, match.index)}<TermHelp term={match[1] ?? ''} help={help} {...extra} />{text.slice(match.index + match[0].length)}</>
}

const COPIED_VISIBLE_MS = 3000
const ERROR_VISIBLE_MS = 6000
const FRESH_VISIBLE_MS = 60_000

type I18n = ScreenProps['i18n']

/** The app while it opens: grey header, a status line and a disabled input. */
export function CaptureLoading({ i18n }: { i18n: I18n }) {
  const { t } = i18n
  return (
    <div className="ws-screen">
      <HeaderSkeleton />
      <div className="ws-empty" role="status"><p className="ws-empty__body">{t('app.loading')}</p></div>
      <Composer
        value="" onChange={() => {}} onSubmit={() => {}} label={t('capture.noteLabel')} placeholder={t('capture.placeholder')}
        disabled canSubmit={false} expanded={false} onExpandedChange={() => {}} submitLabel={t('capture.save')} submitLongLabel={t('capture.saveLong')}
        expandLabel={t('capture.expand')} collapseLabel={t('capture.collapse')} hint={plainHint(t('capture.hint', { shortcut: currentSaveShortcutLabel() }))}
      />
    </div>
  )
}

export function CaptureScreen({ kv, memos, refreshMemos, activeTab, i18n, navigate }: ScreenProps) {
  const { t, locale, formatDate } = i18n
  const shortcut = currentSaveShortcutLabel()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const timelineRef = useRef<HTMLDivElement>(null)

  const pageUrl = activeTab?.url
  const onGuidePage = isGuideUrl(pageUrl)
  const canWrite = canCaptureOnUrl(pageUrl)
  const pageKey = pageUrl ? normalizeUrl(pageUrl) : undefined
  const pageMemos = useMemo(() => (pageUrl ? memosForUrl(memos, pageUrl) : []), [memos, pageUrl])

  const { note, changeNote, clearNote } = useNoteDraft(kv, canWrite ? pageUrl : undefined)
  const preview = usePagePreview(activeTab, canWrite)
  const picker = usePicker(activeTab, canWrite, canWrite && !preview.quoteUnavailable, t)
  const [guideNotice, setGuideNotice] = useState<GuideNoticeState | undefined>(undefined)

  useEffect(() => {
    let alive = true
    const loadNotice = () => {
      void loadGuideNotice(kv).then((next) => { if (alive) setGuideNotice(next) }).catch(() => {})
    }
    loadNotice()
    const stop = kv.subscribe((changes) => {
      if (GUIDE_NOTICE_KEY in changes) loadNotice()
    })
    return () => {
      alive = false
      stop()
    }
  }, [kv])

  const bannerKind = !onGuidePage && guideNotice ? shouldShowGuideBanner(guideNotice, Date.now()) : undefined
  const openBannerGuide = () => {
    const next = markGuideRead(guideNotice)
    setGuideNotice(next)
    void saveGuideNotice(kv, next).catch(() => {})
    void openGuidePage(bannerKind === 'update' ? 'whats-new' : 'start')
  }
  const dismissBanner = () => {
    const next = dismissGuideBanner(guideNotice, new Date())
    setGuideNotice(next)
    void saveGuideNotice(kv, next).catch(() => {})
  }
  /** The site whose "press Allow to quote" bubble is open, and the sites that have had it. */
  const [quoteTipHost, setQuoteTipHost] = useState<string | undefined>(undefined)
  const quoteTipShown = useRef(new Set<string>())

  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState<{ id: string; time: string } | undefined>(undefined)
  const [editText, setEditText] = useState('')
  // A memo that holds a quote may be saved with nothing written.
  const editingMemo = editing ? pageMemos.find((memo) => memo.id === editing.id) : undefined
  const editingQuoted = editingMemo !== undefined && hasQuote(editingMemo)
  const pickReady = picker.state.status === 'done' && picker.state.pageKey === pageKey && picker.state.image !== undefined
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const [saveFailed, setSaveFailed] = useState<'save' | 'edit' | undefined>(undefined)
  const [freshId, setFreshId] = useState<string | undefined>(undefined)
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | undefined>(undefined)
  const [copiedCount, setCopiedCount] = useState<number | undefined>(undefined)
  const [transientError, setTransientError] = useState<string | undefined>(undefined)
  /** Shown for a while after a jump whose quote is no longer on the page. */
  const [jumpNote, setJumpNote] = useState<string | undefined>(undefined)

  // Another page: nothing of the previous one (edit, error, fresh mark) carries over.
  useEffect(() => {
    setEditing(undefined)
    setSaveFailed(undefined)
    setFreshId(undefined)
    setCopiedCount(undefined)
    setTransientError(undefined)
  }, [pageKey])

  useEffect(() => {
    if (copiedCount === undefined) return
    const timer = setTimeout(() => setCopiedCount(undefined), COPIED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [copiedCount])

  useEffect(() => {
    if (!transientError) return
    const timer = setTimeout(() => setTransientError(undefined), ERROR_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [transientError])

  useEffect(() => {
    if (!freshId) return
    const timer = setTimeout(() => setFreshId(undefined), FRESH_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [freshId])

  useEffect(() => {
    if (!pendingUndo) return
    const timer = setTimeout(() => setPendingUndo(undefined), Math.max(0, pendingUndo.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [pendingUndo])

  // The newest memo is at the bottom: keep it in view when memos arrive or the page changes.
  const lastMemoId = pageMemos[0]?.id
  useEffect(() => {
    const element = timelineRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [lastMemoId, pageKey, pendingUndo, expanded, jumpNote])

  useEffect(() => {
    if (!jumpNote) return
    const timer = setTimeout(() => setJumpNote(undefined), JUMP_NOTE_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [jumpNote])

  // The note is about the page it was shown on.
  useEffect(() => { setJumpNote(undefined) }, [pageKey])

  const jumpTo = useCallback(async (memo: PageMemo) => {
    const spot = spotOf(memo)
    if (!spot || !activeTab) return
    const outcome = await jumpToSpot(activeTab.tabId, spot)
    if (!outcome) {
      // The tab cannot be reached: a quote can still be opened in a new tab.
      if (memo.selectedText) void openPage(urlAtQuote(memo.url, memo.selectedText, memo.position))
      return
    }
    const notice = jumpNotice(outcome)
    setJumpNote(notice ? t(`jump.${notice}`) : undefined)
  }, [activeTab, t])

  const submitNew = useCallback(async () => {
    if (!activeTab || !canWrite || savingRef.current) return
    const text = note.trim()
    savingRef.current = true
    setSaving(true)
    try {
      // Pages that cannot be read simply give no quote: writing does not depend on them.
      const attached = await preview.forSave()
      let capture
      try {
        // The picked image is written first; if that fails, nothing is saved.
        capture = pageKey ? await picker.captureForSave(pageKey) : undefined
      } catch {
        setSaveFailed('save')
        return
      }
      // Nothing written, nothing quoted, nothing picked: nothing to keep.
      if (!text && !attached.selectedText && !capture) return
      const memo: PageMemo = {
        id: crypto.randomUUID(),
        url: activeTab.url,
        ...(activeTab.title ? { title: activeTab.title } : {}),
        note: text,
        ...attached,
        ...(capture ? { capture } : {}),
        createdAt: new Date().toISOString()
      }
      try {
        await putMemo(kv, memo)
      } catch {
        // Nothing was saved: the text stays in the input. An image written above is collected later.
        setSaveFailed('save')
        return
      }
      setSaveFailed(undefined)
      clearNote(memo.url)
      setFreshId(memo.id)
      // The quote was used: the same selection is not offered again, so a
      // second ⌘↵ with nothing written cannot save it twice.
      preview.markSaved(memo.selectedText)
      if (capture) picker.clear()
      if (document.activeElement === inputRef.current) void preview.refresh()
      await refreshMemos()
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [activeTab, canWrite, clearNote, kv, note, pageKey, picker, preview, refreshMemos])

  const startEdit = useCallback((memo: PageMemo) => {
    setSaveFailed(undefined)
    setEditing({ id: memo.id, time: formatDate(new Date(memo.createdAt), { timeStyle: 'short' }) })
    setEditText(memo.note)
    // The textarea keeps its place in the tree, so focus it once the text is in.
    requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      input.setSelectionRange(input.value.length, input.value.length)
    })
  }, [formatDate])

  const cancelEdit = useCallback(() => {
    setEditing(undefined)
    setSaveFailed(undefined)
    inputRef.current?.focus()
  }, [])

  const submitEdit = useCallback(async () => {
    if (!editing || savingRef.current || (editText.trim() === '' && !editingQuoted)) return
    savingRef.current = true
    setSaving(true)
    try {
      await updateMemoNote(kv, editing.id, editText, new Date())
      setEditing(undefined)
      setSaveFailed(undefined)
      await refreshMemos()
    } catch {
      setSaveFailed('edit')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }, [editText, editing, editingQuoted, kv, refreshMemos])

  const deleteMemo = useCallback(async (memo: PageMemo) => {
    try {
      const removed = await removeMemo(kv, memo.id)
      if (!removed) return
      if (editing?.id === memo.id) setEditing(undefined)
      // A second delete replaces the bar: only the latest one can be undone.
      setPendingUndo(startUndo(removed, Date.now()))
      await refreshMemos()
    } catch {
      setTransientError(t('capture.deleteError'))
    }
  }, [editing?.id, kv, refreshMemos, t])

  const undoDelete = useCallback(async () => {
    const pending = pendingUndo
    if (!isUndoOpen(pending, Date.now())) return
    try {
      // The same id and creation time: the memo returns to where it was.
      await putMemo(kv, pending.memo)
      setPendingUndo(undefined)
      await refreshMemos()
    } catch {
      setTransientError(t('capture.undoError'))
    }
  }, [kv, pendingUndo, refreshMemos, t])

  const copyMemos = useCallback(async (list: PageMemo[]) => {
    if (!activeTab) return
    try {
      await copyTextToClipboard(formatPageNotesForClipboard(list, { title: activeTab.title, url: activeTab.url }, locale), locale)
      setCopiedCount(list.length)
    } catch {
      setTransientError(t('capture.copyError'))
    }
  }, [activeTab, locale, t])

  const menuFor = (memo: PageMemo): MenuItem[] => [
    { id: 'copy', label: t('capture.menuCopy'), shortcut: 'C', onSelect: () => { void copyMemos([memo]) } },
    { id: 'edit', label: t('capture.menuEdit'), shortcut: 'E', onSelect: () => startEdit(memo) },
    { id: 'delete', label: t('capture.menuDelete'), shortcut: 'D', danger: true, onSelect: () => { void deleteMemo(memo) } }
  ]

  if (!activeTab) return <CaptureLoading i18n={i18n} />

  const host = pageHostLabel(activeTab.url)
  const count = pageMemos.length
  const subtitle = !canWrite
    ? activeTab.url
    : count === 0 ? t('capture.summaryNone', { host }) : t(count === 1 ? 'capture.summaryOne' : 'capture.summary', { host, count })
  const timeOf = (memo: PageMemo) => formatDate(new Date(memo.createdAt), { timeStyle: 'short' })
  const dayLabel = (day: Date) => {
    const diff = daysBefore(day, new Date())
    if (diff === 0) return t('time.today')
    if (diff === 1) return t('time.yesterday')
    return formatDate(day, { dateStyle: 'long' })
  }

  const isEditing = editing !== undefined
  const undoVisible = pendingUndo !== undefined && normalizeUrl(pendingUndo.memo.url) === pageKey
  const showTimeline = canWrite && (count > 0 || undoVisible)
  const quoteUnavailable = canWrite && !isEditing && preview.quoteUnavailable
  const quoteBlocked = canWrite && !isEditing && !quoteUnavailable && preview.quoteBlocked
  const allowSite = () => {
    // Straight from the click: the permission prompt needs the user gesture.
    void requestSiteAccess(activeTab.url).then((granted) => { if (granted) void preview.refresh() })
  }
  const allSitesHelp = {
    more: t('capture.quoteHelpAllSites', { setting: t('settings.quotesAllSites') }),
    action: { label: t('capture.openSettings'), onSelect: () => navigate('settings', 'quotes') }
  }
  const quoteTipOpen = quoteBlocked && quoteTipHost === host
  const unavailableHint = (
    <span className="ws-composer__hint-text">{hintWithHelp(t('capture.hintUnavailable', { shortcut }), t('capture.quoteHelpUnavailable'))}</span>
  )
  const blockedHint = (
    <>
      <span className="ws-composer__hint-text">{hintWithHelp(t('capture.hintBlocked', { shortcut }), t('capture.quoteHelpBlocked'), allSitesHelp)}</span>
      <button type="button" className={`ws-composer__hint-action${quoteTipOpen ? ' ws-composer__hint-action--ring' : ''}`} aria-label={t('capture.allowSiteLabel')} onClick={allowSite}>{t('capture.allowSite')}</button>
      {quoteTipOpen ? <HintTip {...allSitesHelp} onDismiss={() => { quoteTipShown.current.add(host); setQuoteTipHost(undefined) }}>{t('capture.quoteTip')}</HintTip> : null}
    </>
  )
  // The ⌖ or full-page button was pressed on a tab Webside may not capture: the way in is all-sites access.
  const pickBlocked = canWrite && !isEditing && !quoteUnavailable && (picker.state.status === 'blocked' || picker.state.status === 'needsCapture')
  const blockedSource = (picker.state.status === 'blocked' || picker.state.status === 'needsCapture') ? picker.state.source : 'pick'
  const blockedShortcut = blockedSource === 'fullpage' ? picker.fullPageShortcut : picker.shortcut
  const platformShortcuts = shortcutLabels(currentPlatform())
  const blockedDefaultKeys = formatKeysText(blockedSource === 'fullpage' ? platformShortcuts.fullPage : platformShortcuts.pick, platformShortcuts.apple)
  const pickBlockedHint = (
    <>
      <span className="ws-composer__hint-text">{t('capture.hintPickBlocked', { shortcut })}</span>
      <button type="button" className="ws-composer__hint-action ws-composer__hint-action--ring" aria-label={t('picker.allowAllSitesLabel')} onClick={picker.allowAllSitesAndStart}>{t('picker.allowAllSites')}</button>
      <HintTip
        more={blockedShortcut
          ? t('picker.allowTipShortcut', { shortcut: blockedShortcut })
          : t('picker.allowTipUnset', { keys: blockedDefaultKeys })}
        action={!blockedShortcut ? {
          label: t('picker.allowTipSetShortcut'),
          onSelect: () => {
            picker.clear()
            void openChromeShortcutsPage()
            navigate('shortcutsGuide')
          }
        } : undefined}
        onDismiss={picker.clear}
      >
        {t(blockedSource === 'fullpage' ? 'picker.fullPageAllowTip' : 'picker.allowTip')}
      </HintTip>
    </>
  )
  const hint = !canWrite
    ? t('capture.hintUnsupported')
    : isEditing ? t('capture.hintEdit', { shortcut })
    : quoteUnavailable ? unavailableHint
    : pickBlocked ? pickBlockedHint
    : quoteBlocked ? blockedHint
    : <span className="ws-composer__hint-text">{hintWithHelp(t('capture.hint', { shortcut }), t('capture.quoteHelp'))}</span>

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!canWrite || isEditing) return
    const image = pastedImageFromClipboard(event.clipboardData)
    if (!image) return
    if (!event.clipboardData.getData('text/plain')) event.preventDefault()
    void picker.attachPastedImage(image)
  }

  const copyControl = !canWrite || count === 0 ? undefined : copiedCount !== undefined ? (
    <HeaderStatus icon={<Check size={13} strokeWidth={2.5} aria-hidden="true" />}>
      {t(copiedCount === 1 ? 'capture.copiedOne' : 'capture.copied', { count: copiedCount })}
    </HeaderStatus>
  ) : (
    <Button variant="text" icon={<Copy size={13} aria-hidden="true" />} onClick={() => { void copyMemos(pageMemos) }}>{t('capture.copyAll')}</Button>
  )

  const activeQuoteText = preview.quoteText
  const clearActiveQuote = () => {
    if (preview.quoteText) preview.dismissQuote()
  }
  const failure = saveFailed === 'edit' ? t('capture.editError') : saveFailed === 'save' ? t('capture.saveError') : transientError
  const top = (
    <>
      {failure ? (
        <Notice
          tone="error"
          action={saveFailed ? { label: t('capture.retry'), icon: <RotateCcw size={14} aria-hidden="true" />, onClick: () => { void (saveFailed === 'edit' ? submitEdit() : submitNew()) } } : undefined}
        >
          {failure}
        </Notice>
      ) : null}
      {isEditing ? (
        <EditingBar text={t('capture.editing', { time: editing.time })} cancelLabel={t('capture.cancel')} onCancel={cancelEdit} />
      ) : (
        <>
          <PickPreview
            state={picker.state}
            page={{ title: activeTab.title, url: activeTab.url }}
            pageKey={pageKey}
            t={t}
            locale={locale}
            onCancel={picker.cancel}
            onClear={picker.clear}
            onRemoveImage={picker.removeImageAt}
            onUndoRemoveImage={picker.undoRemoveImage}
            onDownloadAll={() => { void picker.downloadAll() }}
            onOpenLarge={(pageNumber) => { void picker.openPreview(pageNumber) }}
          />
          {activeQuoteText ? <QuoteAttachment text={activeQuoteText} removeLabel={t('capture.quoteRemove')} onRemove={clearActiveQuote} /> : null}
        </>
      )}
    </>
  )

  const newest = pageMemos[0]
  const barLabel = t(count === 1 ? 'capture.collapsedBarOne' : 'capture.collapsedBar', { count })

  return (
    <div className={`ws-screen ws-capture${expanded ? ' ws-capture--expanded' : ''}`}>
      <PageHeader
        title={activeTab.title || t('capture.pageTitleFallback')}
        subtitle={subtitle}
        actions={
          <>
            <IconButton
              label={preview.quoteUnavailable ? t('picker.unavailable') : t('picker.start')}
              title={preview.quoteUnavailable ? t('picker.unavailable') : (picker.shortcut ? `${t('picker.start')} (${picker.shortcut})` : t('picker.start'))}
              icon={<Crosshair size={18} aria-hidden="true" />}
              disabled={!canWrite || preview.quoteUnavailable || picker.state.status === 'picking' || picker.state.status === 'capturingFullPage'}
              onClick={() => { void picker.start() }}
            />
            <IconButton
              label={preview.quoteUnavailable ? t('picker.fullPageUnavailable') : t('picker.fullPageStart')}
              title={preview.quoteUnavailable ? t('picker.fullPageUnavailable') : (picker.fullPageShortcut ? `${t('picker.fullPageStart')} (${picker.fullPageShortcut})` : t('picker.fullPageStart'))}
              icon={<FileDown size={18} aria-hidden="true" />}
              disabled={!canWrite || preview.quoteUnavailable || picker.state.status === 'picking' || picker.state.status === 'capturingFullPage'}
              onClick={() => { void picker.startFullPage() }}
            />
            <IconButton label={t('nav.allNotes')} icon={<Search size={18} aria-hidden="true" />} onClick={() => navigate('allNotes')} />
            <IconButton label={t('nav.settings')} icon={<Settings size={18} aria-hidden="true" />} onClick={() => navigate('settings')} />
          </>
        }
        trailing={copyControl}
      />
      {bannerKind ? (
        <div className="ws-guide-banner" role="region" aria-label={t(bannerKind === 'install' ? 'guide.bannerInstallLead' : 'guide.bannerUpdateLead')}>
          <button type="button" className="ws-guide-banner__open" onClick={openBannerGuide}>
            <Sparkles size={14} aria-hidden="true" />
            <span className="ws-guide-banner__text">
              <strong>{t(bannerKind === 'install' ? 'guide.bannerInstallLead' : 'guide.bannerUpdateLead')}</strong>
              {' · '}
              {t(bannerKind === 'install' ? 'guide.bannerInstallText' : 'guide.bannerUpdateText')}
            </span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
          <button type="button" className="ws-guide-banner__close" aria-label={t('guide.bannerDismiss')} onClick={dismissBanner}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      {expanded && canWrite ? (
        count > 0 && newest ? (
          <button type="button" className="ws-bar" aria-expanded="false" onClick={() => setExpanded(false)}>
            <ChevronDown size={15} aria-hidden="true" />
            <span className="ws-bar__label">{barLabel}</span>
            <span className="ws-bar__latest">{timeOf(newest)} · {newest.note}</span>
          </button>
        ) : null
      ) : showTimeline ? (
        <div className="ws-timeline" ref={timelineRef}>
          <ol className="ws-timeline__list">
            {groupMemosByDay(pageMemos).flatMap((group) => [
              <li key={`day-${group.day.getTime()}`} className="ws-timeline__day">{dayLabel(group.day)}</li>,
              ...group.memos.map((memo) => {
                const fresh = memo.id === freshId
                return (
                  <MemoRow
                    key={memo.id}
                    time={fresh ? t('time.justNow') : timeOf(memo)}
                    note={memo.note}
                    {...(memo.selectedText ? { quote: memo.selectedText } : {})}
                    {...(memo.capture ? {
                      media: (
                        <CaptureQuote
                          capture={memo.capture}
                          openLabel={t('picker.openLarge')}
                          missingLabel={t('picker.imageMissing')}
                          pagesLabel={t('picker.fullPagePages', { count: captureImageEntries(memo.capture).length })}
                          stripHint={t('picker.fullPageStripHint')}
                          onOpen={(pageNumber) => { void openViewer({ memo: memo.id, ...(pageNumber && pageNumber > 1 ? { page: pageNumber } : {}) }) }}
                        />
                      )
                    } : {})}
                    fresh={fresh}
                    current={editing?.id === memo.id}
                    status={fresh ? (
                      <span role="status" className="ws-memo__status"><Check size={13} strokeWidth={2.5} aria-hidden="true" />{t('capture.justSaved')}</span>
                    ) : undefined}
                    menuItems={menuFor(memo)}
                    moreLabel={t('note.moreActions')}
                    menuLabel={t('note.moreActions')}
                    showMoreLabel={t('note.showMore')}
                    showLessLabel={t('note.showLess')}
                    {...(spotOf(memo) && !preview.quoteBlocked && !preview.quoteUnavailable ? { onJump: () => { void jumpTo(memo) }, jumpLabel: t('jump.go') } : {})}
                  />
                )
              })
            ])}
            {undoVisible ? (
              <li key="undo" className="ws-timeline__undo">
                <Notice tone="undo" action={{ label: t('capture.undo'), icon: <Undo2 size={14} aria-hidden="true" />, onClick: () => { void undoDelete() } }}>
                  {t('capture.deleted')}
                </Notice>
              </li>
            ) : null}
            {jumpNote ? (
              <li key="jump" className="ws-timeline__undo">
                <Notice tone="undo">{jumpNote}</Notice>
              </li>
            ) : null}
          </ol>
        </div>
      ) : canWrite ? (
        <EmptyState
          title={t('capture.emptyTitle')}
          action={!onGuidePage ? (
            <Button variant="secondary" size="sm" icon={<ExternalLink size={13} aria-hidden="true" />} onClick={() => { void openGuidePage('start') }}>
              {t('guide.openButton')}
            </Button>
          ) : undefined}
        >
          {t('capture.emptyBody')}
        </EmptyState>
      ) : (
        <EmptyState icon={<Lock size={22} strokeWidth={2} />} title={t('capture.unsupportedTitle')}>{t('capture.unsupportedBody')}</EmptyState>
      )}
      <Composer
        inputRef={inputRef}
        value={isEditing ? editText : note}
        onChange={isEditing ? setEditText : changeNote}
        onSubmit={() => { void (isEditing ? submitEdit() : submitNew()) }}
        {...(isEditing ? { onCancel: cancelEdit } : {})}
        label={t('capture.noteLabel')}
        placeholder={canWrite ? t('capture.placeholder') : t('capture.placeholderUnsupported')}
        disabled={!canWrite}
        canSubmit={!saving && (isEditing
          ? editText.trim() !== '' || editingQuoted
          : note.trim() !== '' || Boolean(activeQuoteText) || pickReady)}
        expanded={expanded && canWrite}
        onExpandedChange={setExpanded}
        submitIcon={!canWrite ? 'lock' : isEditing ? 'check' : 'send'}
        submitLabel={isEditing ? t('capture.saveEdit') : t('capture.save')}
        submitLongLabel={t('capture.saveLong')}
        expandLabel={t('capture.expand')}
        collapseLabel={t('capture.collapse')}
        hint={hint}
        hintLong={isEditing || quoteUnavailable || quoteBlocked || pickBlocked ? hint : t('capture.hintLong', { shortcut })}
        top={top}
        onPaste={handlePaste}
        onFocus={() => {
          // Once for each site: say why a selection does not show as a quote here.
          void preview.refresh().then(() => {
            if (!quoteTipShown.current.has(host)) setQuoteTipHost(host)
          })
        }}
      />
    </div>
  )
}
