import { useCallback, useEffect, useRef, useState } from 'react'
import { requestAllSitesAccess } from '../chromeApi'
import type { Translate } from '../i18n'
import { normalizeUrl } from '../normalizeUrl'
import { PREVIEW_IMAGE_ID, putImage } from '../store/imageStore'
import type { ActiveTab } from '../types'
import { PENDING_PICKER_KEY, PENDING_PICKER_MAX_AGE_MS, PREVIEW_PICK_KEY, START_PICKER_MESSAGE } from './messages'
import { canCaptureTab, captureArea, captureInfo, encodePastedImage, openViewer, pickOnTab, PICKER_KEYS, sendPickerKey } from './picker'
import type { CaptureInfo, CapturedImage } from './picker'
import type { MemoCapture } from './types'

export type PickerState =
  | { status: 'idle' }
  | { status: 'picking' }
  | { status: 'blocked' }
  /** The picker could run here but the screen could not be captured: say so before picking. */
  | { status: 'needsCapture' }
  | { status: 'done'; pageKey: string; info: CaptureInfo; image?: CapturedImage; imageProblem?: 'offscreen' | 'error'; detail?: string }

/** What the viewer tab reads to show a pick that is not saved yet. */
export type PreviewPick = { info: CaptureInfo; page: { title?: string; url: string } }

const PICKER_COMMAND = 'start-area-picker'

type PendingPicker = { windowId?: unknown; at?: unknown }

/**
 * The picker and pasted-image attachment as seen from the panel: start the
 * picker on the tab in view, forward the panel's keys to it while it is open,
 * attach pasted clipboard images, and keep the last attachment for its page
 * until it is saved with a memo or removed.
 */
export function usePicker(tab: ActiveTab | null, enabled: boolean, canPick: boolean, t: Translate) {
  const [state, setState] = useState<PickerState>({ status: 'idle' })
  /** The picker shortcut as Chrome has it assigned; empty when none is set. */
  const [shortcut, setShortcut] = useState('')
  const tabRef = useRef(tab)
  const enabledRef = useRef(enabled)
  const canPickRef = useRef(canPick)
  const stateRef = useRef(state)
  const seqRef = useRef(0)
  /** The tab the picker is open on, while it is open. */
  const pickingTabRef = useRef<number | undefined>(undefined)
  const imageUrlRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    tabRef.current = tab
    enabledRef.current = enabled
    canPickRef.current = canPick
  }, [tab, enabled, canPick])

  const replace = useCallback((next: PickerState) => {
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
    imageUrlRef.current = next.status === 'done' ? next.image?.url : undefined
    stateRef.current = next
    setState(next)
  }, [])

  const start = useCallback(async () => {
    const current = tabRef.current
    const tabId = current?.tabId
    if (!current || tabId === undefined || !enabledRef.current || !canPickRef.current || pickingTabRef.current !== undefined) return
    const pageKey = normalizeUrl(current.url)
    const seq = ++seqRef.current
    pickingTabRef.current = tabId
    if (!(await canCaptureTab(tabId))) {
      if (seq === seqRef.current) {
        pickingTabRef.current = undefined
        replace({ status: 'needsCapture' })
      }
      return
    }
    if (seq !== seqRef.current) return
    replace({ status: 'picking' })
    const result = await pickOnTab(tabId, { hint: t('picker.pageHint') })
    if (seq !== seqRef.current) return
    pickingTabRef.current = undefined
    if (result.kind === 'cancel') {
      replace({ status: 'idle' })
      return
    }
    if (result.kind === 'blocked') {
      replace({ status: 'blocked' })
      return
    }
    const info = captureInfo(result, t)
    try {
      const image = await captureArea(tabId, result)
      if (seq !== seqRef.current) {
        if (image) URL.revokeObjectURL(image.url)
        return
      }
      replace(image ? { status: 'done', pageKey, info, image } : { status: 'done', pageKey, info, imageProblem: 'offscreen' })
    } catch (error) {
      if (seq === seqRef.current) replace({ status: 'done', pageKey, info, imageProblem: 'error', ...(error instanceof Error ? { detail: error.message } : {}) })
    }
  }, [replace, t])

  /** Call straight from the click: Chrome asks only inside the user gesture. */
  const allowAllSitesAndStart = useCallback(() => {
    void requestAllSitesAccess().then((granted) => { if (granted) void start() })
  }, [start])

  /** Attaches an image pasted from the clipboard, converting it to WebP. Works on any writable page. */
  const attachPastedImage = useCallback(async (blob: Blob) => {
    const current = tabRef.current
    if (!current || !enabledRef.current) return
    const open = pickingTabRef.current
    if (open !== undefined) {
      sendPickerKey(open, 'Escape')
      pickingTabRef.current = undefined
    }
    const pageKey = normalizeUrl(current.url)
    const seq = ++seqRef.current
    const info: CaptureInfo = { kind: 'pasted', title: t('picker.pastedTitle'), headings: [] }
    try {
      const image = await encodePastedImage(blob)
      if (seq !== seqRef.current) {
        URL.revokeObjectURL(image.url)
        return
      }
      replace({ status: 'done', pageKey, info, image })
    } catch (error) {
      if (seq === seqRef.current) replace({ status: 'done', pageKey, info, imageProblem: 'error', ...(error instanceof Error ? { detail: error.message } : {}) })
    }
  }, [replace, t])

  /** Ends an open picker; its result comes back as a cancel. */
  const cancel = useCallback(() => {
    const tabId = pickingTabRef.current
    if (tabId !== undefined) sendPickerKey(tabId, 'Escape')
  }, [])

  const clear = useCallback(() => {
    seqRef.current += 1
    replace({ status: 'idle' })
  }, [replace])

  /**
   * The capture to save with a memo written on `pageKey` now: its image goes
   * to the image store first. Nothing when there is no pick with an image for
   * that page. A failed image write throws, so the memo is not saved without it.
   */
  const captureForSave = useCallback(async (pageKey: string): Promise<MemoCapture | undefined> => {
    const current = stateRef.current
    if (current.status !== 'done' || current.pageKey !== pageKey || !current.image) return undefined
    const { image, info } = current
    const imageId = crypto.randomUUID()
    await putImage({ id: imageId, blob: image.blob, createdAt: new Date().toISOString() })
    return { ...info, imageId, image: { type: image.blob.type, width: image.width, height: image.height, bytes: image.blob.size } }
  }, [])

  /** The unsaved pick in a tab of its own, at full size. */
  const openPreview = useCallback(async () => {
    const current = stateRef.current
    const page = tabRef.current
    if (current.status !== 'done' || !current.image || !page) return
    await putImage({ id: PREVIEW_IMAGE_ID, blob: current.image.blob, createdAt: new Date().toISOString() })
    const preview: PreviewPick = { info: current.info, page: { title: page.title, url: page.url } }
    await chrome.storage.session.set({ [PREVIEW_PICK_KEY]: preview })
    await openViewer({ preview: true })
  }, [])

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.commands?.getAll) return
    void chrome.commands.getAll().then((commands) => {
      setShortcut(commands.find((command) => command.name === PICKER_COMMAND)?.shortcut ?? '')
    }).catch(() => {})
  }, [])

  // Another tab or page: close an open picker and drop notices. A finished
  // pick stays with its page and shows again when that page is back in view.
  const tabId = tab?.tabId
  const url = tab?.url
  useEffect(() => {
    const open = pickingTabRef.current
    if (open !== undefined) sendPickerKey(open, 'Escape')
    pickingTabRef.current = undefined
    if (stateRef.current.status === 'done') return
    seqRef.current += 1
    replace({ status: 'idle' })
  }, [tabId, url, replace])

  // While picking, the panel usually still has focus: pass the keys on.
  const picking = state.status === 'picking'
  useEffect(() => {
    if (!picking) return
    const onKeyDown = (event: KeyboardEvent) => {
      const open = pickingTabRef.current
      if (open === undefined || !PICKER_KEYS[event.key]) return
      event.preventDefault()
      event.stopPropagation()
      sendPickerKey(open, event.key)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [picking])

  // The picker shortcut: a message when the panel was open, a session note when it had to open.
  const ready = tabId !== undefined
  useEffect(() => {
    if (!ready || typeof chrome === 'undefined' || !chrome.runtime?.onMessage || !chrome.windows?.getCurrent) return
    let windowId: number | undefined
    let disposed = false
    const startFor = (requested: unknown) => {
      if (requested !== windowId) return
      void chrome.storage.session?.remove(PENDING_PICKER_KEY).catch(() => {})
      void start()
    }
    const onMessage = (message: unknown) => {
      const request = message as { type?: unknown; windowId?: unknown } | null
      if (request?.type === START_PICKER_MESSAGE) startFor(request.windowId)
    }
    void chrome.windows.getCurrent().then(async (current) => {
      if (disposed) return
      windowId = current.id
      const stored = await chrome.storage.session?.get(PENDING_PICKER_KEY).catch(() => undefined)
      const pending = stored?.[PENDING_PICKER_KEY] as PendingPicker | undefined
      if (!disposed && pending && typeof pending.at === 'number' && Date.now() - pending.at < PENDING_PICKER_MAX_AGE_MS) startFor(pending.windowId)
    }).catch(() => {})
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      disposed = true
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [ready, start])

  useEffect(() => () => {
    const open = pickingTabRef.current
    if (open !== undefined) sendPickerKey(open, 'Escape')
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current)
  }, [])

  return { state, shortcut, start, cancel, clear, allowAllSitesAndStart, attachPastedImage, captureForSave, openPreview }
}
