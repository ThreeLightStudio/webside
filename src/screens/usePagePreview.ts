import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { readPageContext } from '../chromeApi'
import { normalizeUrl } from '../normalizeUrl'
import { quoteAfterDismiss, quoteAfterRead, selectedTextForSave, UNREAD_QUOTE } from '../quotePreview'
import type { QuotePreviewState } from '../quotePreview'
import type { ActiveTab } from '../types'

/**
 * What would be attached to a memo written now: the selected text of the page
 * and the video position. Read when the input gains focus or the panel becomes
 * visible; the memo is saved with exactly what is shown. A page that cannot be
 * read simply shows nothing: writing never depends on this.
 */
export function usePagePreview(tab: ActiveTab | null, enabled: boolean, inputRef: RefObject<HTMLTextAreaElement | null>) {
  const tabRef = useRef(tab)
  const enabledRef = useRef(enabled)
  const stateRef = useRef<QuotePreviewState>(UNREAD_QUOTE)
  const mediaRef = useRef<number | undefined>(undefined)
  const seqRef = useRef(0)
  /** The read in flight, so a save started right after it waits for what will be shown. */
  const pendingRef = useRef<Promise<void> | undefined>(undefined)
  const [quoteText, setQuoteText] = useState<string | undefined>(undefined)
  const [mediaTime, setMediaTime] = useState<number | undefined>(undefined)

  useEffect(() => {
    tabRef.current = tab
    enabledRef.current = enabled
  }, [tab, enabled])

  const apply = useCallback((state: QuotePreviewState, media: number | undefined) => {
    stateRef.current = state
    mediaRef.current = media
    setQuoteText(state.text)
    setMediaTime(media)
  }, [])

  const refresh = useCallback(() => {
    const current = tabRef.current
    if (!current || !enabledRef.current) return Promise.resolve()
    const seq = ++seqRef.current
    const pending = readPageContext(current.tabId).then((context) => {
      if (seq !== seqRef.current) return
      apply(quoteAfterRead(stateRef.current, context.selectedText), context.mediaTimeSeconds)
    }).catch(() => {})
    pendingRef.current = pending
    return pending
  }, [apply])

  /** Forget what was read; the next read starts fresh (after a save, or on another page). */
  const reset = useCallback(() => {
    seqRef.current += 1
    apply(UNREAD_QUOTE, undefined)
  }, [apply])

  const dismissQuote = useCallback(() => {
    apply(quoteAfterDismiss(stateRef.current), mediaRef.current)
  }, [apply])

  // A different page or tab has a different selection and video: drop the preview.
  const pageKey = tab ? normalizeUrl(tab.url) : undefined
  const tabId = tab?.tabId
  useEffect(() => {
    reset()
    if (pageKey !== undefined && document.activeElement === inputRef.current) void refresh()
  }, [pageKey, tabId, reset, refresh, inputRef])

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
   * The quote and video position a save attaches: the preview as shown, or a
   * fresh read when no preview was ever read for this page.
   */
  const forSave = useCallback(async (): Promise<{ selectedText?: string; mediaTimeSeconds?: number }> => {
    await pendingRef.current
    const state = stateRef.current
    const fresh = state.read ? {} : await readPageContext(tabRef.current?.tabId)
    const selectedText = selectedTextForSave(state, fresh.selectedText)
    const mediaTimeSeconds = state.read ? mediaRef.current : fresh.mediaTimeSeconds
    return {
      ...(selectedText ? { selectedText } : {}),
      ...(mediaTimeSeconds !== undefined ? { mediaTimeSeconds } : {})
    }
  }, [])

  return { quoteText, mediaTime, refresh, reset, dismissQuote, forSave }
}
