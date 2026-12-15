/**
 * Marks an unpacked development install in the browser toolbar with an
 * inverted yellow icon and "Webside (Dev)" tooltip, so it is never confused
 * with the Chrome Web Store install. Store installs carry `update_url` and
 * stay untouched.
 */

const DEV_BG = '#FFE14D'
const DEV_FG = '#1B1B1A'
const DEV_TITLE = 'Webside (Dev)'
const ICON_SIZES = [16, 32] as const

/** True for an unpacked local install; false for a Chrome Web Store install. */
export function isDevInstall(manifest: { update_url?: string } | undefined): boolean {
  return Boolean(manifest) && !manifest?.update_url
}

/** Draws the inverted Webside W mark (same geometry as icon-master-small.svg) at `size`×`size`. */
export function renderDevIcon(size: number): ImageData | undefined {
  if (typeof OffscreenCanvas === 'undefined') return undefined
  const canvas = new OffscreenCanvas(size, size)
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined

  const scale = size / 64
  ctx.scale(scale, scale)

  ctx.fillStyle = DEV_BG
  ctx.beginPath()
  ctx.roundRect(0, 0, 64, 64, 14)
  ctx.fill()

  ctx.strokeStyle = DEV_FG
  ctx.lineWidth = 8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.moveTo(9, 20)
  ctx.lineTo(17, 44)
  ctx.lineTo(25, 25)
  ctx.lineTo(33, 44)
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(45, 44)
  ctx.lineTo(54, 20)
  ctx.stroke()

  return ctx.getImageData(0, 0, size, size)
}

export function applyDevActionMark() {
  if (typeof chrome === 'undefined' || !chrome.runtime?.getManifest || !chrome.action) return
  if (!isDevInstall(chrome.runtime.getManifest())) return
  chrome.action.setTitle({ title: DEV_TITLE }).catch(() => {})
  const imageData: Record<string, ImageData> = {}
  for (const size of ICON_SIZES) {
    const data = renderDevIcon(size)
    if (data) imageData[String(size)] = data
  }
  if (Object.keys(imageData).length > 0) {
    chrome.action.setIcon({ imageData }).catch(() => {})
  }
}
