import type { MessageKey, Translate } from '../i18n'
import { PICKER_KEY_MESSAGE } from './messages'
import { runPicker } from './pageScript'
import type { MemoCapture, Pick, PickedElement, PickerLabels, PickRect, PickResult, PickViewport } from './types'

/** Keys the panel forwards to the page while the picker is open. */
export const PICKER_KEYS: Record<string, true> = { Escape: true, Enter: true, ArrowUp: true, ArrowDown: true }

/**
 * Opens the picker on the tab and waits for the user. Refused (no activeTab
 * grant, no site access, a chrome:// page, …) comes back as `blocked`.
 */
export async function pickOnTab(tabId: number, labels: PickerLabels): Promise<PickResult | { kind: 'blocked' }> {
  try {
    const [injection] = await chrome.scripting.executeScript({ target: { tabId }, func: runPicker, args: [labels] })
    return (injection?.result as PickResult | undefined) ?? { kind: 'cancel' }
  } catch {
    return { kind: 'blocked' }
  }
}

export function sendPickerKey(tabId: number, key: string) {
  chrome.tabs.sendMessage(tabId, { type: PICKER_KEY_MESSAGE, key }).catch(() => {})
}

export type CropBox = { sx: number; sy: number; sw: number; sh: number }

/**
 * The part of a viewport capture that shows `rect`. The capture is in device
 * pixels, so the scale comes from the image width (zoom and devicePixelRatio
 * included). Undefined when nothing of the rect is on screen.
 */
export function cropBox(rect: PickRect, viewport: PickViewport, imageWidth: number, imageHeight: number): CropBox | undefined {
  if (viewport.width <= 0 || imageWidth <= 0 || imageHeight <= 0) return undefined
  const scale = imageWidth / viewport.width
  const left = Math.max(0, rect.x)
  const top = Math.max(0, rect.y)
  const right = Math.min(viewport.width, rect.x + rect.width)
  const bottom = Math.min(viewport.height, rect.y + rect.height)
  if (right <= left || bottom <= top) return undefined
  const sx = Math.round(left * scale)
  const sy = Math.round(top * scale)
  const sw = Math.min(imageWidth - sx, Math.round((right - left) * scale))
  const sh = Math.min(imageHeight - sy, Math.round((bottom - top) * scale))
  if (sw <= 0 || sh <= 0) return undefined
  return { sx, sy, sw, sh }
}

const WEBP_QUALITY = 0.85

type Encoded = { blob: Blob; width: number; height: number }

async function encodeArea(image: ImageBitmap, box: CropBox, type: string): Promise<Encoded> {
  const width = box.sw
  const height = box.sh
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('2d context unavailable')
  context.drawImage(image, box.sx, box.sy, box.sw, box.sh, 0, 0, width, height)
  const blob = await canvas.convertToBlob(type === 'image/png' ? { type } : { type, quality: WEBP_QUALITY })
  return { blob, width, height }
}

export type CapturedImage = {
  /** WebP at the screen's own pixel density. */
  blob: Blob
  url: string
  width: number
  height: number
}

/** Chrome allows only two captures a second; the probe at the start may be the other one. */
const CAPTURE_QUOTA_WAIT_MS = 600

async function captureVisible(windowId: number, options: chrome.tabs.CaptureVisibleTabOptions): Promise<string> {
  try {
    return await chrome.tabs.captureVisibleTab(windowId, options)
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes('MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND')) throw error
    await new Promise((resolve) => { setTimeout(resolve, CAPTURE_QUOTA_WAIT_MS) })
    return await chrome.tabs.captureVisibleTab(windowId, options)
  }
}

/**
 * Whether the tab in view can be captured, checked before the user spends a
 * pick on it. captureVisibleTab needs activeTab (the toolbar icon or a
 * shortcut on this tab) or access to all sites: access granted to one site
 * lets the picker run but not capture. Only that refusal says no; anything
 * else is left to the capture after the pick.
 */
export async function canCaptureTab(tabId: number): Promise<boolean> {
  try {
    const tab = await chrome.tabs.get(tabId)
    await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 1 })
    return true
  } catch (error) {
    return !(error instanceof Error && error.message.includes('activeTab'))
  }
}

/** Captures the visible tab and cuts out the picked area. */
export async function captureArea(tabId: number, pick: Pick): Promise<CapturedImage | undefined> {
  const tab = await chrome.tabs.get(tabId)
  const dataUrl = await captureVisible(tab.windowId, { format: 'png' })
  const image = await createImageBitmap(await (await fetch(dataUrl)).blob())
  try {
    const box = cropBox(pick.rect, pick.viewport, image.width, image.height)
    if (!box) return undefined
    const native = await encodeArea(image, box, 'image/webp')
    return { blob: native.blob, url: URL.createObjectURL(native.blob), width: native.width, height: native.height }
  } finally {
    image.close()
  }
}

/**
 * Encodes a pasted clipboard image as WebP (quality 0.85) at its native pixel
 * dimensions, matching area captures. Animated GIFs or environments without
 * OffscreenCanvas keep the original blob.
 */
export async function encodePastedImage(blob: Blob): Promise<CapturedImage> {
  if (typeof createImageBitmap === 'function') {
    const image = await createImageBitmap(blob)
    try {
      if (blob.type !== 'image/gif' && typeof OffscreenCanvas !== 'undefined') {
        try {
          const encoded = await encodeArea(image, { sx: 0, sy: 0, sw: image.width, sh: image.height }, 'image/webp')
          return { blob: encoded.blob, url: URL.createObjectURL(encoded.blob), width: encoded.width, height: encoded.height }
        } catch {
          // Fall back to the original blob if WebP conversion is unsupported.
        }
      }
      return { blob, url: URL.createObjectURL(blob), width: image.width, height: image.height }
    } finally {
      image.close()
    }
  }
  return { blob, url: URL.createObjectURL(blob), width: 0, height: 0 }
}

/** First image file on a paste event's clipboard payload, if any. */
export function pastedImageFromClipboard(data: { items?: DataTransferItemList; files?: FileList } | null | undefined): File | undefined {
  if (!data) return undefined
  if (data.items) {
    for (const item of Array.from(data.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) return file
      }
    }
  }
  if (data.files) {
    for (const file of Array.from(data.files)) {
      if (file.type.startsWith('image/')) return file
    }
  }
  return undefined
}

/** The clipboard takes images as PNG only. */
export async function copyImageToClipboard(blob: Blob) {
  const image = await createImageBitmap(blob)
  try {
    const png = await encodeArea(image, { sx: 0, sy: 0, sw: image.width, sh: image.height }, 'image/png')
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png.blob })])
  } finally {
    image.close()
  }
}

/** What a capture says about itself, without its image. */
export type CaptureInfo = Omit<MemoCapture, 'imageId' | 'image'>

const ROLE_NOUNS: Record<string, MessageKey> = {
  link: 'picker.roleLink',
  button: 'picker.roleButton',
  heading: 'picker.roleHeading',
  img: 'picker.roleImage',
  list: 'picker.roleList',
  listitem: 'picker.roleListItem',
  table: 'picker.roleTable',
  textbox: 'picker.roleField',
  combobox: 'picker.roleField',
  checkbox: 'picker.roleField',
  radio: 'picker.roleField',
  navigation: 'picker.roleNavigation',
  banner: 'picker.roleHeader',
  contentinfo: 'picker.roleFooter',
  main: 'picker.roleMain',
  article: 'picker.roleArticle',
  form: 'picker.roleForm',
  dialog: 'picker.roleDialog'
}

const TITLE_NAME_MAX = 40

function shortName(text: string | undefined) {
  if (!text) return undefined
  return text.length > TITLE_NAME_MAX ? `${text.slice(0, TITLE_NAME_MAX - 1)}…` : text
}

/**
 * What a person would call the pick: its own words first, the kind of thing
 * after (‘Wireless earbuds’ link). A region is named by the heading above it.
 */
export function pickTitle(pick: Pick, t: Translate): string {
  if (pick.kind === 'region') {
    const heading = pick.headings[pick.headings.length - 1]
    return heading ? t('picker.titleRegion', { heading: shortName(heading) ?? heading }) : t('picker.titleRegionFallback')
  }
  const role = t(ROLE_NOUNS[pick.element.role ?? ''] ?? 'picker.roleOther')
  const name = shortName(pick.element.name ?? pick.element.text)
  return name ? t('picker.titleNamed', { name, role }) : t('picker.titleUnnamed', { role })
}

export function captureInfo(pick: Pick, t: Translate): CaptureInfo {
  const element = pick.kind === 'element' ? pick.element : pick.within
  return {
    kind: pick.kind,
    title: pickTitle(pick, t),
    headings: pick.kind === 'element' ? pick.element.headings : pick.headings,
    ...(element ? { element } : {}),
    rect: pick.rect,
    viewport: pick.viewport
  }
}

function elementLines(element: PickedElement, t: Translate): string[] {
  const ids = [
    element.id ? `id: ${element.id}` : undefined,
    element.testId ? `data-testid: ${element.testId}` : undefined,
    element.classes?.length ? `class: ${element.classes.join(' ')}` : undefined
  ].filter(Boolean)
  return [
    element.text ? `${t('picker.text')}: ${element.text}` : undefined,
    `${t('picker.selector')}: \`${element.selector}\` (${t('picker.selectorMatches', { count: element.selectorMatches })})${element.inShadow ? ` · ${t('picker.inShadow')}` : ''}`,
    element.landmarks.length ? `${t('picker.landmarks')}: ${element.landmarks.join(' › ')}` : undefined,
    ids.length ? ids.join(' · ') : undefined,
    element.href ? `href: ${element.href}` : undefined,
    element.src ? `src: ${element.src}` : undefined
  ].filter((line): line is string => line !== undefined)
}

/** Plain text a person can read and an agent can act on. */
export function formatCaptureForClipboard(info: CaptureInfo, page: { title?: string; url: string }, t: Translate): string {
  const kindKey = info.kind === 'element'
    ? 'picker.kindElement'
    : info.kind === 'region'
      ? 'picker.kindRegion'
      : info.kind === 'fullpage'
        ? 'picker.kindFullPage'
        : 'picker.kindPasted'
  const position = info.rect && info.viewport
    ? t('picker.position', {
      size: `${Math.round(info.rect.width)}×${Math.round(info.rect.height)}`,
      x: Math.round(info.rect.x),
      y: Math.round(info.rect.y),
      viewport: `${info.viewport.width}×${info.viewport.height}`
    })
    : undefined
  const lines = [
    `[${t(kindKey)}] ${info.title}`,
    `${t('picker.page')}: ${page.title ? `${page.title} — ` : ''}${page.url}`,
    ...(info.headings.length ? [`${t('picker.within')}: ${info.headings.join(' › ')}`] : []),
    ...(info.element ? elementLines(info.element, t) : []),
    ...(position ? [position] : [])
  ]
  return lines.join('\n')
}

/** The viewer opens in a tab of its own: a large view is what it is for. */
export function openViewer(query: ({ memo: string } | { preview: true }) & { page?: number }) {
  const base = 'memo' in query ? `memo=${encodeURIComponent(query.memo)}` : 'preview=1'
  const suffix = query.page && query.page > 1 ? `&page=${query.page}` : ''
  return chrome.tabs.create({ url: chrome.runtime.getURL(`viewer.html?${base}${suffix}`), active: true })
}
