import { useCallback, useEffect, useRef, useState } from 'react'
import { getDraft, removeDraft, setDraft } from '../drafts'
import { normalizeUrl } from '../normalizeUrl'
import type { Kv } from '../store/kv'
import { loadDrafts, updateDrafts } from '../store/settingsStore'

const DRAFT_SAVE_DELAY_MS = 400

/**
 * The text being written for the page in view. It is kept as a draft per page
 * (400 ms after the last keystroke, and at once when the panel is hidden), and
 * brought back when the page is opened again. Storage failures never block typing.
 */
export function useNoteDraft(kv: Kv, url: string | undefined) {
  const [note, setNote] = useState('')
  const noteRef = useRef('')
  const urlRef = useRef<string | undefined>(undefined)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** True while the input holds edits that are not in the drafts store yet. */
  const dirtyRef = useRef(false)

  const persist = useCallback((pageUrl: string, text: string) => {
    clearTimeout(timerRef.current)
    timerRef.current = undefined
    dirtyRef.current = false
    const now = Date.now()
    void updateDrafts(kv, (current) => setDraft(current, pageUrl, text, now)).catch(() => {})
  }, [kv])

  const flush = useCallback(() => {
    const pageUrl = urlRef.current
    if (pageUrl && dirtyRef.current) persist(pageUrl, noteRef.current)
  }, [persist])

  const changeNote = useCallback((value: string) => {
    setNote(value)
    noteRef.current = value
    dirtyRef.current = true
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(flush, DRAFT_SAVE_DELAY_MS)
  }, [flush])

  /** After a memo was saved: the input and the kept draft both go. */
  const clearNote = useCallback((pageUrl: string) => {
    clearTimeout(timerRef.current)
    timerRef.current = undefined
    dirtyRef.current = false
    void updateDrafts(kv, (current) => removeDraft(current, pageUrl)).catch(() => {})
    const current = urlRef.current
    if (!current || normalizeUrl(current) === normalizeUrl(pageUrl)) {
      setNote('')
      noteRef.current = ''
    }
  }, [kv])

  useEffect(() => {
    if (!url) {
      urlRef.current = undefined
      return
    }
    const previousUrl = urlRef.current
    urlRef.current = url
    // A new timestamp or tracking parameter is still the same page: keep the draft.
    const samePage = previousUrl !== undefined && normalizeUrl(previousUrl) === normalizeUrl(url)
    if (samePage) return
    // Keep what was written for the page left, bring back what was written for this one.
    if (previousUrl && dirtyRef.current) persist(previousUrl, noteRef.current)
    setNote('')
    noteRef.current = ''
    dirtyRef.current = false
    void loadDrafts(kv).then((drafts) => {
      const draft = getDraft(drafts, url, Date.now())
      // Skip it when the user already typed, or moved on, while it loaded.
      if (!draft || noteRef.current !== '' || urlRef.current !== url) return
      setNote(draft)
      noteRef.current = draft
    }).catch(() => {})
  }, [kv, persist, url])

  useEffect(() => {
    // The panel can be closed at any moment: write what is typed as soon as it is hidden.
    const onVisibilityChange = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  return { note, changeNote, clearNote }
}
