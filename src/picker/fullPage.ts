import { createZip } from '../store/zip'
import type { ZipEntry } from '../store/zip'
import {
  captureDownloadSlug,
  computeA4SliceBounds,
  computeScrollSteps,
  computeTargetWidth,
  FULLPAGE_MAX_CSS_HEIGHT,
  FULLPAGE_MAX_STEPS
} from './fullPageMath'
import { prepareFullPage, restoreFullPage, scrollFullPageStep } from './fullPageScript'
import type { CapturedImage } from './picker'

const WEBP_QUALITY = 0.85
/** Respect Chrome's MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND (~2/s) with a small safety margin. */
const CAPTURE_MIN_INTERVAL_MS = 560
const CAPTURE_RETRY_WAIT_MS = 650

export type FullPageProgress = {
  captured: number
  total: number
}

export class FullPageAbortedError extends Error {
  constructor() {
    super('Full-page capture aborted')
    this.name = 'FullPageAbortedError'
  }
}

export class FullPageBlockedError extends Error {
  constructor() {
    super('Full-page capture blocked on this page')
    this.name = 'FullPageBlockedError'
  }
}

type CapturedTile = {
  scrollY: number
  bitmap: ImageBitmap
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new FullPageAbortedError()); return }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new FullPageAbortedError())
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function captureVisiblePaced(windowId: number, lastCaptureAt: { value: number }, signal?: AbortSignal): Promise<string> {
  const elapsed = Date.now() - lastCaptureAt.value
  if (lastCaptureAt.value > 0 && elapsed < CAPTURE_MIN_INTERVAL_MS) {
    await wait(CAPTURE_MIN_INTERVAL_MS - elapsed, signal)
  }
  if (signal?.aborted) throw new FullPageAbortedError()
  try {
    lastCaptureAt.value = Date.now()
    return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' })
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND')) throw error
    await wait(CAPTURE_RETRY_WAIT_MS, signal)
    lastCaptureAt.value = Date.now()
    return await chrome.tabs.captureVisibleTab(windowId, { format: 'png' })
  }
}

/**
 * Computes per-row horizontal luminance variance across the assembled page so
 * A4 cuts can snap onto blank margins instead of slicing through lines of text.
 * Uses a downsampled width (~120 px) so scanning even a tall page takes only a few ms.
 */
function sampleRowVariances(tiles: CapturedTile[], totalHeightPx: number, pageWidthPx: number, cssToOutScale: number): Float32Array {
  const variances = new Float32Array(totalHeightPx)
  const sampleWidth = Math.min(120, Math.max(24, pageWidthPx))
  // Process in chunks <= 4096 px tall so we never allocate a huge canvas.
  const CHUNK_HEIGHT = 4096
  const probe = new OffscreenCanvas(sampleWidth, Math.min(CHUNK_HEIGHT, totalHeightPx))
  const ctx = probe.getContext('2d', { willReadFrequently: true })
  if (!ctx) return variances

  for (let chunkTop = 0; chunkTop < totalHeightPx; chunkTop += CHUNK_HEIGHT) {
    const chunkHeight = Math.min(CHUNK_HEIGHT, totalHeightPx - chunkTop)
    if (probe.height !== chunkHeight) probe.height = chunkHeight
    ctx.clearRect(0, 0, sampleWidth, chunkHeight)

    for (const tile of tiles) {
      const tileTop = Math.round(tile.scrollY * cssToOutScale)
      const tileHeight = Math.round((tile.bitmap.height / tile.bitmap.width) * pageWidthPx)
      const overlapTop = Math.max(chunkTop, tileTop)
      const overlapBottom = Math.min(chunkTop + chunkHeight, tileTop + tileHeight)
      if (overlapBottom <= overlapTop) continue

      const srcRatioY = tile.bitmap.height / tileHeight
      const sy = (overlapTop - tileTop) * srcRatioY
      const sh = (overlapBottom - overlapTop) * srcRatioY
      ctx.drawImage(tile.bitmap, 0, sy, tile.bitmap.width, sh, 0, overlapTop - chunkTop, sampleWidth, overlapBottom - overlapTop)
    }

    const pixels = ctx.getImageData(0, 0, sampleWidth, chunkHeight).data
    for (let row = 0; row < chunkHeight; row += 1) {
      let sum = 0
      let sumSq = 0
      const rowOffset = row * sampleWidth * 4
      for (let x = 0; x < sampleWidth; x += 1) {
        const idx = rowOffset + x * 4
        const lum = pixels[idx] * 0.299 + pixels[idx + 1] * 0.587 + pixels[idx + 2] * 0.114
        sum += lum
        sumSq += lum * lum
      }
      const mean = sum / sampleWidth
      const variance = Math.max(0, sumSq / sampleWidth - mean * mean)
      variances[chunkTop + row] = Math.sqrt(variance)
    }
  }

  return variances
}

/**
 * Renders each A4 slice directly from the overlapping viewport tiles into its own
 * OffscreenCanvas, avoiding Chrome's 32,767 px single-canvas height limit completely.
 */
async function sliceTilesToWebP(
  tiles: CapturedTile[],
  totalHeightPx: number,
  pageWidthPx: number,
  cssToOutScale: number
): Promise<CapturedImage[]> {
  const rowVariances = sampleRowVariances(tiles, totalHeightPx, pageWidthPx, cssToOutScale)
  const bounds = computeA4SliceBounds(totalHeightPx, pageWidthPx, rowVariances)
  const results: CapturedImage[] = []

  for (const bound of bounds) {
    const canvas = new OffscreenCanvas(pageWidthPx, bound.height)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('2d context unavailable')
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    for (const tile of tiles) {
      const tileTop = Math.round(tile.scrollY * cssToOutScale)
      const tileHeight = Math.round((tile.bitmap.height / tile.bitmap.width) * pageWidthPx)
      const overlapTop = Math.max(bound.top, tileTop)
      const overlapBottom = Math.min(bound.top + bound.height, tileTop + tileHeight)
      if (overlapBottom <= overlapTop) continue

      const srcRatioY = tile.bitmap.height / tileHeight
      const sy = (overlapTop - tileTop) * srcRatioY
      const sh = (overlapBottom - overlapTop) * srcRatioY
      const dy = overlapTop - bound.top
      const dh = overlapBottom - overlapTop
      ctx.drawImage(tile.bitmap, 0, sy, tile.bitmap.width, sh, 0, dy, pageWidthPx, dh)
    }

    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: WEBP_QUALITY })
    results.push({
      blob,
      url: URL.createObjectURL(blob),
      width: pageWidthPx,
      height: bound.height
    })
  }

  return results
}

/**
 * Scrolls `tabId` from top to bottom, captures each viewport respecting Chrome's
 * capture quota, hides fixed/sticky chrome after frame 1, restores the page in
 * `finally`, and slices the result into crisp A4-ratio WebP images.
 */
export async function captureFullPage(
  tabId: number,
  options: { signal?: AbortSignal; onProgress?: (progress: FullPageProgress) => void } = {}
): Promise<CapturedImage[]> {
  const { signal, onProgress } = options
  if (signal?.aborted) throw new FullPageAbortedError()

  const tab = await chrome.tabs.get(tabId)
  let metrics
  try {
    const [prep] = await chrome.scripting.executeScript({ target: { tabId }, func: prepareFullPage })
    metrics = prep?.result
  } catch {
    throw new FullPageBlockedError()
  }
  if (!metrics) throw new FullPageBlockedError()

  const tiles: CapturedTile[] = []
  const lastCaptureAt = { value: 0 }

  try {
    let steps = computeScrollSteps(metrics.scrollHeight, metrics.viewportHeight, FULLPAGE_MAX_CSS_HEIGHT, FULLPAGE_MAX_STEPS)
    let measuredHeight = Math.min(metrics.scrollHeight, FULLPAGE_MAX_CSS_HEIGHT)
    onProgress?.({ captured: 0, total: steps.length })

    for (let i = 0; i < steps.length; i += 1) {
      if (signal?.aborted) throw new FullPageAbortedError()
      const targetY = steps[i]
      let actualY = targetY

      if (i > 0) {
        const [stepRes] = await chrome.scripting.executeScript({
          target: { tabId },
          func: scrollFullPageStep,
          args: [targetY, true]
        })
        const step = stepRes?.result
        if (step) {
          actualY = step.scrollY
          const updatedHeight = Math.min(step.scrollHeight, FULLPAGE_MAX_CSS_HEIGHT)
          if (updatedHeight > measuredHeight) {
            measuredHeight = updatedHeight
            steps = computeScrollSteps(measuredHeight, metrics.viewportHeight, FULLPAGE_MAX_CSS_HEIGHT, FULLPAGE_MAX_STEPS)
          }
        }
        // Stop if the page could not scroll past the previous captured stop.
        if (tiles.length > 0 && actualY <= tiles[tiles.length - 1].scrollY) break
      }

      const dataUrl = await captureVisiblePaced(tab.windowId, lastCaptureAt, signal)
      if (signal?.aborted) throw new FullPageAbortedError()
      const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob())
      tiles.push({ scrollY: actualY, bitmap })
      onProgress?.({ captured: tiles.length, total: Math.max(steps.length, tiles.length) })
    }

    if (tiles.length === 0) throw new Error('No frames captured')

    const first = tiles[0].bitmap
    const pageWidthPx = computeTargetWidth(metrics.viewportWidth, first.width / Math.max(1, metrics.viewportWidth))
    const cssToOutScale = pageWidthPx / Math.max(1, metrics.viewportWidth)
    const lastTile = tiles[tiles.length - 1]
    const lastTileHeightPx = Math.round((lastTile.bitmap.height / lastTile.bitmap.width) * pageWidthPx)
    const totalHeightPx = Math.max(lastTileHeightPx, Math.round(lastTile.scrollY * cssToOutScale) + lastTileHeightPx)

    return await sliceTilesToWebP(tiles, totalHeightPx, pageWidthPx, cssToOutScale)
  } finally {
    for (const tile of tiles) tile.bitmap.close()
    await chrome.scripting.executeScript({ target: { tabId }, func: restoreFullPage }).catch(() => {})
  }
}

function triggerDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function extensionForType(type: string): string {
  if (type === 'image/png') return 'png'
  if (type === 'image/jpeg') return 'jpg'
  return 'webp'
}

/** Downloads one image directly, or packs multiple images into a numbered ZIP archive. */
export async function downloadCaptureBlobs(blobs: Blob[], title: string | undefined, singleIndex?: number): Promise<void> {
  if (blobs.length === 0) return
  const slug = captureDownloadSlug(title)
  if (blobs.length === 1) {
    const blob = blobs[0]
    const ext = extensionForType(blob.type)
    const suffix = singleIndex != null ? `-p${singleIndex + 1}` : ''
    triggerDownload(blob, `${slug}${suffix}.${ext}`)
    return
  }
  const entries: ZipEntry[] = []
  for (let i = 0; i < blobs.length; i += 1) {
    const blob = blobs[i]
    const ext = extensionForType(blob.type)
    const num = String(i + 1).padStart(2, '0')
    entries.push({ name: `${slug}-${num}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()) })
  }
  const zip = createZip(entries, new Date())
  triggerDownload(zip, `${slug}-${blobs.length}p.zip`)
}
