import { useCallback, useEffect, useRef, useState } from 'react'
import { readPageContext, subscribeAccessChanges } from '../chromeApi'
import { positionForSave } from '../memoPosition'
import type { MemoPosition } from '../memoPosition'
import { normalizeUrl } from '../normalizeUrl'
import { quoteAfterDismiss, quoteAfterRead, quoteAfterSave, selectedTextForSave, UNREAD_QUOTE } from '../quotePreview'
import type { QuotePreviewState } from '../quotePreview'
import { isQuoteUnavailableUrl } from '../siteAccess'
import type { ActiveTab } from '../types'

/**
 * What would be attached to a memo written now: the selected text of the page,
 * and where the page was scrolled to when that was read.
 * Read when the page in view changes, when the input gains focus and when the
 * panel becomes visible; the memo is saved with exactly what is shown. A page that cannot be
 * read simply shows nothing: writing never depends on this.
 */
export function usePagePreview(tab: ActiveTab | null, enabled: boolean) {
  const tabRef = useRef(tab)
  const enabledRef = useRef(enabled)
  const stateRef = useRef<QuotePreviewState>(UNREAD_QUOTE)
  /** Where the page was at the last read; it goes with the quote that read showed. */
  const positionRef = useRef<MemoPosition | undefined>(undefined)
  const lastSeqRef = useRef<number | undefined>(undefined)
  const seqRef = useRef(0)
  /** The read in flight, so a save started right after it waits for what will be shown. */
  const pendingRef = useRef<Promise<void> | undefined>(undefined)
  const [quoteText, setQuoteText] = useState<string | undefined>(undefined)
  /** The last read of this tab was refused on a normal web page. */
  const [quoteBlocked, setQuoteBlocked] = useState(false)
  /** The last read of this tab showed Chrome blocks extension scripts here. */
  const [readUnavailable, setReadUnavailable] = useState(false)

  useEffect(() => {
    tabRef.current = tab
    enabledRef.current = enabled
  }, [tab, enabled])

  const apply = useCallback((state: QuotePreviewState) => {
    stateRef.current = state
    setQuoteText(state.text)
  }, [])

  const refresh = useCallback(() => {
    const current = tabRef.current
    if (!current || !enabledRef.current) return Promise.resolve()
    if (isQuoteUnavailableUrl(current.url)) {
      setQuoteBlocked(false)
      setReadUnavailable(true)
      apply(UNREAD_QUOTE)
      return Promise.resolve()
    }
    const seq = ++seqRef.current
    const pending = readPageContext(current.tabId, current.url).then((context) => {
      if (seq !== seqRef.current) return
      setQuoteBlocked(context.blocked === true)
      setReadUnavailable(context.unavailable === true)
      // A read that failed says nothing new: the last known place stands.
      if (context.position) positionRef.current = context.position
      if (context.selectionSeq !== undefined) lastSeqRef.current = context.selectionSeq
      apply(quoteAfterRead(stateRef.current, context.selectedText, context.selectionSeq))
    }).catch(() => {})
    pendingRef.current = pending
    return pending
  }, [apply])

  /** Forget what was read; the next read starts fresh (after a save, or on another page). */
  const reset = useCallback(() => {
    seqRef.current += 1
    positionRef.current = undefined
    lastSeqRef.current = undefined
    setQuoteBlocked(false)
    setReadUnavailable(false)
    apply(UNREAD_QUOTE)
  }, [apply])

  const dismissQuote = useCallback(() => {
    apply(quoteAfterDismiss(stateRef.current))
  }, [apply])

  /** After a save: the quote it took stays hidden until the page's selection changes. */
  const markSaved = useCallback((savedText: string | undefined) => {
    seqRef.current += 1
    apply(quoteAfterSave(stateRef.current, savedText, stateRef.current.seq ?? lastSeqRef.current))
  }, [apply])

  // A different page or tab has a different selection: drop the preview.
  const pageKey = tab ? normalizeUrl(tab.url) : undefined
  const tabId = tab?.tabId
  useEffect(() => {
    reset()
    // Read at once, focused or not: whether this tab can be read should show
    // as soon as the tab changes, not only after the input is clicked.
    if (pageKey !== undefined) void refresh()
  }, [pageKey, tabId, reset, refresh])

  // Allowing or removing site access changes what can be read: read again.
  useEffect(() => subscribeAccessChanges(() => { void refresh() }), [refresh])

  useEffect(() => {
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') void refresh() }
    // Clicking anywhere in the panel after selecting on the page (the save
    // button included) refreshes the preview, not only focusing the input.
    const onWindowFocus = () => { void refresh() }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', onWindowFocus)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', onWindowFocus)
    }
  }, [refresh])

  /**
   * The quote and position a save attaches: the preview as shown and where
   * the page was when it was read, or a fresh read when no preview was ever
   * read for this page.
   */
  const forSave = useCallback(async (): Promise<{ selectedText?: string; position?: MemoPosition }> => {
    await pendingRef.current
    const state = stateRef.current
    const fresh = state.read ? {} : await readPageContext(tabRef.current?.tabId, tabRef.current?.url)
    if (fresh.selectionSeq !== undefined) lastSeqRef.current = fresh.selectionSeq
    const selectedText = selectedTextForSave(state, fresh.selectedText)
    const position = positionForSave(state.read ? positionRef.current : fresh.position, selectedText)
    return { ...(selectedText ? { selectedText } : {}), ...(position ? { position } : {}) }
  }, [])

  const quoteUnavailable = enabled && tab !== null && (isQuoteUnavailableUrl(tab.url) || readUnavailable)
  return { quoteText, quoteBlocked, quoteUnavailable, refresh, dismissQuote, markSaved, forSave }
}
