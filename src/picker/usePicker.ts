import { useCallback, useEffect, useRef, useState } from 'react'
import { requestAllSitesAccess } from '../chromeApi'
import type { Translate } from '../i18n'
import { normalizeUrl } from '../normalizeUrl'
import { previewImageId, putImage } from '../store/imageStore'
import type { ActiveTab } from '../types'
import { captureFullPage, downloadCaptureBlobs, FullPageAbortedError, FullPageBlockedError } from './fullPage'
import {
  PENDING_FULLPAGE_KEY,
  PENDING_PICKER_KEY,
  PENDING_PICKER_MAX_AGE_MS,
  PREVIEW_PICK_KEY,
  START_FULLPAGE_MESSAGE,
  START_PICKER_MESSAGE
} from './messages'
import { canCaptureTab, captureArea, captureInfo, encodePastedImage, openViewer, pickOnTab, PICKER_KEYS, sendPickerKey } from './picker'
import type { CaptureInfo, CapturedImage } from './picker'
import type { CaptureImageEntry, CaptureImageMeta, MemoCapture } from './types'

export type CaptureSource = 'pick' | 'fullpage'

export type RemovedImageUndo = {
  image: CapturedImage
  index: number
}

export type PickerState =
  | { status: 'idle' }
  | { status: 'picking' }
  | { status: 'capturingFullPage'; captured: number; total: number }
  | { status: 'blocked'; source: CaptureSource }
  /** The tab could not be captured without activeTab or all-sites access. */
  | { status: 'needsCapture'; source: CaptureSource }
  | {
      status: 'done'
      pageKey: string
      info: CaptureInfo
      /** Primary image (same as `images[0]`), kept for single-image callers. */
      image?: CapturedImage
      /** All attached images in display order (1 for single capture, N for multi-page). */
      images: CapturedImage[]
      /** Last individually removed page, available to restore until another change happens. */
      undoRemoved?: RemovedImageUndo
      imageProblem?: 'offscreen' | 'error'
      detail?: string
    }

/** What the viewer tab reads to show a pick/capture that is not saved yet. */
export type PreviewPick = {
  info: CaptureInfo
  page: { title?: string; url: string }
  /** Tab the user was writing on, so the preview viewer can jump straight back to it. */
  sourceTabId?: number
  /** Metadata of every preview image stored under `previewImageId(0..n-1)`. */
  images?: CaptureImageMeta[]
}

const PICKER_COMMAND = 'start-area-picker'
const FULLPAGE_COMMAND = 'capture-full-page'

type PendingTrigger = { windowId?: unknown; at?: unknown }

function imageMetaOf(image: CapturedImage): CaptureImageMeta {
  return { type: image.blob.type, width: image.width, height: image.height, bytes: image.blob.size }
}

/**
 * Manages area picking, pasted images, and A4-split full-page captures in the side panel:
 * forwards keys while picking, shows progress and supports Esc cancel during full-page capture,
 * keeps a horizontal multi-image strip with per-page removal/undo, and writes blobs on save.
 */
export function usePicker(tab: ActiveTab | null, enabled: boolean, canPick: boolean, t: Translate) {
  const [state, setState] = useState<PickerState>({ status: 'idle' })
  const [shortcut, setShortcut] = useState('')
  const [fullPageShortcut, setFullPageShortcut] = useState('')
  const tabRef = useRef(tab)
  const enabledRef = useRef(enabled)
  const canPickRef = useRef(canPick)
  const stateRef = useRef(state)
  const seqRef = useRef(0)
  const pickingTabRef = useRef<number | undefined>(undefined)
  const fullPageAbortRef = useRef<AbortController | undefined>(undefined)
  const liveUrlsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    tabRef.current = tab
    enabledRef.current = enabled
    canPickRef.current = canPick
  }, [tab, enabled, canPick])

  const syncUrls = useCallback((next: PickerState) => {
    const keep = new Set<string>()
    if (next.status === 'done') {
      for (const img of next.images) keep.add(img.url)
      if (next.undoRemoved) keep.add(next.undoRemoved.image.url)
    }
    for (const url of liveUrlsRef.current) {
      if (!keep.has(url)) URL.revokeObjectURL(url)
    }
    liveUrlsRef.current = keep
  }, [])

  const replace = useCallback((next: PickerState) => {
    syncUrls(next)
    stateRef.current = next
    setState(next)
  }, [syncUrls])

  const start = useCallback(async () => {
    const current = tabRef.current
    const tabId = current?.tabId
    if (!current || tabId === undefined || !enabledRef.current || !canPickRef.current || pickingTabRef.current !== undefined || fullPageAbortRef.current) return
    const pageKey = normalizeUrl(current.url)
    const seq = ++seqRef.current
    pickingTabRef.current = tabId
    if (!(await canCaptureTab(tabId))) {
      if (seq === seqRef.current) {
        pickingTabRef.current = undefined
        replace({ status: 'needsCapture', source: 'pick' })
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
      replace({ status: 'blocked', source: 'pick' })
      return
    }
    const info = captureInfo(result, t)
    try {
      const image = await captureArea(tabId, result)
      if (seq !== seqRef.current) {
        if (image) URL.revokeObjectURL(image.url)
        return
      }
      replace(image
        ? { status: 'done', pageKey, info, image, images: [image] }
        : { status: 'done', pageKey, info, images: [], imageProblem: 'offscreen' })
    } catch (error) {
      if (seq === seqRef.current) replace({ status: 'done', pageKey, info, images: [], imageProblem: 'error', ...(error instanceof Error ? { detail: error.message } : {}) })
    }
  }, [replace, t])

  const startFullPage = useCallback(async () => {
    const current = tabRef.current
    const tabId = current?.tabId
    if (!current || tabId === undefined || !enabledRef.current || !canPickRef.current || fullPageAbortRef.current) return
    const open = pickingTabRef.current
    if (open !== undefined) {
      sendPickerKey(open, 'Escape')
      pickingTabRef.current = undefined
    }
    const pageKey = normalizeUrl(current.url)
    const seq = ++seqRef.current
    const controller = new AbortController()
    fullPageAbortRef.current = controller

    if (!(await canCaptureTab(tabId))) {
      if (seq === seqRef.current) {
        fullPageAbortRef.current = undefined
        replace({ status: 'needsCapture', source: 'fullpage' })
      }
      return
    }
    if (seq !== seqRef.current || controller.signal.aborted) {
      if (fullPageAbortRef.current === controller) fullPageAbortRef.current = undefined
      return
    }

    replace({ status: 'capturingFullPage', captured: 0, total: 1 })
    const info: CaptureInfo = { kind: 'fullpage', title: t('picker.fullPageTitle'), headings: [] }

    try {
      const images = await captureFullPage(tabId, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (seq === seqRef.current) {
            replace({ status: 'capturingFullPage', captured: progress.captured, total: progress.total })
          }
        }
      })
      if (fullPageAbortRef.current === controller) fullPageAbortRef.current = undefined
      if (seq !== seqRef.current) {
        for (const img of images) URL.revokeObjectURL(img.url)
        return
      }
      replace({ status: 'done', pageKey, info, image: images[0], images })
    } catch (error) {
      if (fullPageAbortRef.current === controller) fullPageAbortRef.current = undefined
      if (seq !== seqRef.current) return
      if (error instanceof FullPageAbortedError) {
        replace({ status: 'idle' })
        return
      }
      if (error instanceof FullPageBlockedError) {
        replace({ status: 'blocked', source: 'fullpage' })
        return
      }
      replace({ status: 'done', pageKey, info, images: [], imageProblem: 'error', ...(error instanceof Error ? { detail: error.message } : {}) })
    }
  }, [replace, t])

  /** Call straight from the click: Chrome asks only inside the user gesture. */
  const allowAllSitesAndStart = useCallback(() => {
    const current = stateRef.current
    const source: CaptureSource = (current.status === 'blocked' || current.status === 'needsCapture') ? current.source : 'pick'
    void requestAllSitesAccess().then((granted) => {
      if (!granted) return
      if (source === 'fullpage') void startFullPage()
      else void start()
    })
  }, [start, startFullPage])

  /** Attaches an image pasted from the clipboard, converting it to WebP. Works on any writable page. */
  const attachPastedImage = useCallback(async (blob: Blob) => {
    const current = tabRef.current
    if (!current || !enabledRef.current) return
    const open = pickingTabRef.current
    if (open !== undefined) {
      sendPickerKey(open, 'Escape')
      pickingTabRef.current = undefined
    }
    if (fullPageAbortRef.current) {
      fullPageAbortRef.current.abort()
      fullPageAbortRef.current = undefined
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
      replace({ status: 'done', pageKey, info, image, images: [image] })
    } catch (error) {
      if (seq === seqRef.current) replace({ status: 'done', pageKey, info, images: [], imageProblem: 'error', ...(error instanceof Error ? { detail: error.message } : {}) })
    }
  }, [replace, t])

  /** Ends an open picker or aborts an in-progress full-page capture. */
  const cancel = useCallback(() => {
    const tabId = pickingTabRef.current
    if (tabId !== undefined) sendPickerKey(tabId, 'Escape')
    if (fullPageAbortRef.current) {
      fullPageAbortRef.current.abort()
      fullPageAbortRef.current = undefined
    }
  }, [])

  const clear = useCallback(() => {
    seqRef.current += 1
    if (fullPageAbortRef.current) {
      fullPageAbortRef.current.abort()
      fullPageAbortRef.current = undefined
    }
    replace({ status: 'idle' })
  }, [replace])

  /** Removes a single image from a multi-image strip (with one-step undo). */
  const removeImageAt = useCallback((index: number) => {
    const current = stateRef.current
    if (current.status !== 'done' || index < 0 || index >= current.images.length) return
    const removed = current.images[index]
    const nextImages = current.images.filter((_, i) => i !== index)
    if (nextImages.length === 0) {
      replace({ status: 'idle' })
      return
    }
    replace({
      ...current,
      image: nextImages[0],
      images: nextImages,
      undoRemoved: { image: removed, index }
    })
  }, [replace])

  const undoRemoveImage = useCallback(() => {
    const current = stateRef.current
    if (current.status !== 'done' || !current.undoRemoved) return
    const { image, index } = current.undoRemoved
    const nextImages = [...current.images]
    nextImages.splice(Math.min(index, nextImages.length), 0, image)
    replace({
      ...current,
      image: nextImages[0],
      images: nextImages,
      undoRemoved: undefined
    })
  }, [replace])

  /** Downloads every currently attached image (single file or ZIP). */
  const downloadAll = useCallback(async () => {
    const current = stateRef.current
    const page = tabRef.current
    if (current.status !== 'done' || current.images.length === 0) return
    await downloadCaptureBlobs(current.images.map((img) => img.blob), page?.title || current.info.title)
  }, [])

  /**
   * Writes every attached image to the image store first, returning the MemoCapture
   * ready to attach to a memo. Throws if any image write fails.
   */
  const captureForSave = useCallback(async (pageKey: string): Promise<MemoCapture | undefined> => {
    const current = stateRef.current
    if (current.status !== 'done' || current.pageKey !== pageKey || current.images.length === 0) return undefined
    const { images, info } = current
    const now = new Date().toISOString()
    const entries: CaptureImageEntry[] = []
    for (const img of images) {
      const imageId = crypto.randomUUID()
      await putImage({ id: imageId, blob: img.blob, createdAt: now })
      entries.push({ imageId, image: imageMetaOf(img) })
    }
    const [first, ...rest] = entries
    return {
      ...info,
      imageId: first.imageId,
      image: first.image,
      ...(rest.length > 0 ? { extraImages: rest } : {})
    }
  }, [])

  /** Opens the unsaved pick/capture in a tab of its own, optionally jumping to `pageNumber` (1-based). */
  const openPreview = useCallback(async (pageNumber?: number) => {
    const current = stateRef.current
    const page = tabRef.current
    if (current.status !== 'done' || current.images.length === 0 || !page) return
    const now = new Date().toISOString()
    for (let i = 0; i < current.images.length; i += 1) {
      await putImage({ id: previewImageId(i), blob: current.images[i].blob, createdAt: now })
    }
    const preview: PreviewPick = {
      info: current.info,
      page: { title: page.title, url: page.url },
      ...(page.tabId != null ? { sourceTabId: page.tabId } : {}),
      images: current.images.map(imageMetaOf)
    }
    await chrome.storage.session.set({ [PREVIEW_PICK_KEY]: preview })
    await openViewer({ preview: true, ...(pageNumber && pageNumber > 1 ? { page: pageNumber } : {}) })
  }, [])

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.commands?.getAll) return
    const load = () => {
      void chrome.commands.getAll().then((commands) => {
        setShortcut(commands.find((command) => command.name === PICKER_COMMAND)?.shortcut ?? '')
        setFullPageShortcut(commands.find((command) => command.name === FULLPAGE_COMMAND)?.shortcut ?? '')
      }).catch(() => {})
    }
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])

  // Another tab or page: close an open picker or abort a running full-page capture.
  // A finished capture stays with its page and shows again when that page is back in view.
  const tabId = tab?.tabId
  const url = tab?.url
  useEffect(() => {
    const open = pickingTabRef.current
    if (open !== undefined) sendPickerKey(open, 'Escape')
    pickingTabRef.current = undefined
    if (fullPageAbortRef.current) {
      fullPageAbortRef.current.abort()
      fullPageAbortRef.current = undefined
    }
    if (stateRef.current.status === 'done') return
    seqRef.current += 1
    replace({ status: 'idle' })
  }, [tabId, url, replace])

  // While picking or capturing full page, forward/handle Escape from the panel.
  const picking = state.status === 'picking'
  const capturingFull = state.status === 'capturingFullPage'
  useEffect(() => {
    if (!picking && !capturingFull) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (capturingFull && event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        cancel()
        return
      }
      const open = pickingTabRef.current
      if (open === undefined || !PICKER_KEYS[event.key]) return
      event.preventDefault()
      event.stopPropagation()
      sendPickerKey(open, event.key)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [picking, capturingFull, cancel])

  // Keyboard command triggers (area picker + full-page capture): message when open, session note when newly opened.
  const ready = tabId !== undefined
  useEffect(() => {
    if (!ready || typeof chrome === 'undefined' || !chrome.runtime?.onMessage || !chrome.windows?.getCurrent) return
    let windowId: number | undefined
    let disposed = false
    const startPickerFor = (requested: unknown) => {
      if (requested !== windowId) return
      void chrome.storage.session?.remove(PENDING_PICKER_KEY).catch(() => {})
      void start()
    }
    const startFullPageFor = (requested: unknown) => {
      if (requested !== windowId) return
      void chrome.storage.session?.remove(PENDING_FULLPAGE_KEY).catch(() => {})
      void startFullPage()
    }
    const onMessage = (message: unknown) => {
      const request = message as { type?: unknown; windowId?: unknown } | null
      if (request?.type === START_PICKER_MESSAGE) startPickerFor(request.windowId)
      else if (request?.type === START_FULLPAGE_MESSAGE) startFullPageFor(request.windowId)
    }
    void chrome.windows.getCurrent().then(async (current) => {
      if (disposed) return
      windowId = current.id
      const stored = await chrome.storage.session?.get([PENDING_PICKER_KEY, PENDING_FULLPAGE_KEY]).catch(() => undefined)
      const pendingPick = stored?.[PENDING_PICKER_KEY] as PendingTrigger | undefined
      if (!disposed && pendingPick && typeof pendingPick.at === 'number' && Date.now() - pendingPick.at < PENDING_PICKER_MAX_AGE_MS) {
        startPickerFor(pendingPick.windowId)
        return
      }
      const pendingFull = stored?.[PENDING_FULLPAGE_KEY] as PendingTrigger | undefined
      if (!disposed && pendingFull && typeof pendingFull.at === 'number' && Date.now() - pendingFull.at < PENDING_PICKER_MAX_AGE_MS) {
        startFullPageFor(pendingFull.windowId)
      }
    }).catch(() => {})
    chrome.runtime.onMessage.addListener(onMessage)
    return () => {
      disposed = true
      chrome.runtime.onMessage.removeListener(onMessage)
    }
  }, [ready, start, startFullPage])

  useEffect(() => () => {
    const open = pickingTabRef.current
    if (open !== undefined) sendPickerKey(open, 'Escape')
    if (fullPageAbortRef.current) fullPageAbortRef.current.abort()
    for (const liveUrl of liveUrlsRef.current) URL.revokeObjectURL(liveUrl)
    liveUrlsRef.current.clear()
  }, [])

  return {
    state,
    shortcut,
    fullPageShortcut,
    start,
    startFullPage,
    cancel,
    clear,
    removeImageAt,
    undoRemoveImage,
    downloadAll,
    allowAllSitesAndStart,
    attachPastedImage,
    captureForSave,
    openPreview
  }
}
