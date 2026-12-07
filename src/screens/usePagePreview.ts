import { useCallback, useEffect, useRef, useState } from 'react'
import { readPageContext, subscribeAccessChanges } from '../chromeApi'
import { normalizeUrl } from '../normalizeUrl'
import { quoteAfterDismiss, quoteAfterRead, quoteAfterSave, selectedTextForSave, UNREAD_QUOTE } from '../quotePreview'
import type { QuotePreviewState } from '../quotePreview'
import type { ActiveTab } from '../types'

/**
 * What would be attached to a memo written now: the selected text of the page.
 * Read when the page in view changes, when the input gains focus and when the
 * panel becomes visible; the memo is saved with exactly what is shown. A page that cannot be
 * read simply shows nothing: writing never depends on this.
 */
export function usePagePreview(tab: ActiveTab | null, enabled: boolean) {
  const tabRef = useRef(tab)
  const enabledRef = useRef(enabled)
  const stateRef = useRef<QuotePreviewState>(UNREAD_QUOTE)
  const seqRef = useRef(0)
  /** The read in flight, so a save started right after it waits for what will be shown. */
  const pendingRef = useRef<Promise<void> | undefined>(undefined)
  const [quoteText, setQuoteText] = useState<string | undefined>(undefined)
  /** The last read of this tab was refused on a normal web page. */
  const [quoteBlocked, setQuoteBlocked] = useState(false)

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
    const seq = ++seqRef.current
    const pending = readPageContext(current.tabId, current.url).then((context) => {
      if (seq !== seqRef.current) return
      setQuoteBlocked(context.blocked === true)
      apply(quoteAfterRead(stateRef.current, context.selectedText))
    }).catch(() => {})
    pendingRef.current = pending
    return pending
  }, [apply])

  /** Forget what was read; the next read starts fresh (after a save, or on another page). */
  const reset = useCallback(() => {
    seqRef.current += 1
    setQuoteBlocked(false)
    apply(UNREAD_QUOTE)
  }, [apply])

  const dismissQuote = useCallback(() => {
    apply(quoteAfterDismiss(stateRef.current))
  }, [apply])

  /** After a save: the quote it took stays hidden until the page's selection changes. */
  const markSaved = useCallback((savedText: string | undefined) => {
    seqRef.current += 1
    apply(quoteAfterSave(stateRef.current, savedText))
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
   * The quote a save attaches: the preview as shown, or a
   * fresh read when no preview was ever read for this page.
   */
  const forSave = useCallback(async (): Promise<{ selectedText?: string }> => {
    await pendingRef.current
    const state = stateRef.current
    const fresh = state.read ? {} : await readPageContext(tabRef.current?.tabId, tabRef.current?.url)
    const selectedText = selectedTextForSave(state, fresh.selectedText)
    return selectedText ? { selectedText } : {}
  }, [])

  return { quoteText, quoteBlocked, refresh, dismissQuote, markSaved, forSave }
}
