/**
 * Pure geometry and sizing rules for full-page A4-ratio captures.
 * Kept separate from Chrome and Canvas APIs so every edge case is unit-tested.
 */

/** Cap rendered page width so each A4 slice stays crisp for reading and AI vision without bloating storage. */
export const FULLPAGE_MAX_WIDTH = 2048
/** Hard WebP bitstream limit is 16,383 px; stay safely below it. */
export const WEBP_SAFE_MAX_HEIGHT = 16_000
/** Guard against infinite-scroll pages running forever (CSS pixels). */
export const FULLPAGE_MAX_CSS_HEIGHT = 40_000
/** Maximum viewport captures per run (~30 screens at ~600ms pacing). */
export const FULLPAGE_MAX_STEPS = 32
/** A4 aspect ratio: height / width = sqrt(2). */
export const A4_RATIO = Math.SQRT2
/** Keep a single image when total height is within +15% of one A4 page. */
const SINGLE_PAGE_TOLERANCE = 1.15
/** Search ±12% around each A4 boundary for the cleanest blank horizontal row. */
const BREAK_SEARCH_RATIO = 0.12

export type SliceBound = { top: number; height: number }

/**
 * Target pixel width of the captured page:
 * - Preserves native DPR up to `FULLPAGE_MAX_WIDTH` (2048 px)
 * - Never drops below `1x` CSS pixel width so body text remains crisp
 */
export function computeTargetWidth(viewportWidth: number, devicePixelRatio: number): number {
  const cssWidth = Math.max(1, Math.round(viewportWidth))
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1
  const nativeWidth = Math.round(cssWidth * dpr)
  return Math.max(cssWidth, Math.min(nativeWidth, FULLPAGE_MAX_WIDTH))
}

/**
 * Scroll stops (`window.scrollTo(0, y)`) from top to bottom of the document.
 * Always starts at 0 and includes the bottom stop `totalHeight - viewportHeight`
 * when the page is taller than one viewport.
 */
export function computeScrollSteps(
  totalHeight: number,
  viewportHeight: number,
  maxCssHeight = FULLPAGE_MAX_CSS_HEIGHT,
  maxSteps = FULLPAGE_MAX_STEPS
): number[] {
  const vh = Math.max(1, Math.floor(viewportHeight))
  const capped = Math.min(Math.max(vh, Math.ceil(totalHeight)), maxCssHeight)
  if (capped <= vh) return [0]
  const maxY = capped - vh
  const steps: number[] = []
  let y = 0
  while (steps.length < maxSteps) {
    steps.push(y)
    if (y >= maxY) break
    y = Math.min(y + vh, maxY)
  }
  return steps
}

/**
 * Splits a full page of `totalHeightPx` × `pageWidthPx` into contiguous A4-ratio
 * vertical slices (`slices[i].top + slices[i].height === slices[i + 1].top`).
 *
 * When `rowVariances` (one luminance variance value per pixel row, lower = flatter
 * background / blank margin) is supplied, each cut searches ±12% around the A4
 * height for the cleanest blank horizontal line so text rows are not sliced in half.
 */
export function computeA4SliceBounds(
  totalHeightPx: number,
  pageWidthPx: number,
  rowVariances?: ArrayLike<number>
): SliceBound[] {
  const total = Math.max(1, Math.round(totalHeightPx))
  const width = Math.max(1, Math.round(pageWidthPx))
  const target = Math.min(Math.max(1, Math.round(width * A4_RATIO)), WEBP_SAFE_MAX_HEIGHT)

  if (total <= Math.min(Math.round(target * SINGLE_PAGE_TOLERANCE), WEBP_SAFE_MAX_HEIGHT)) {
    return [{ top: 0, height: total }]
  }

  const searchRadius = Math.round(target * BREAK_SEARCH_RATIO)
  const slices: SliceBound[] = []
  let cursor = 0

  while (cursor < total) {
    const remaining = total - cursor
    if (remaining <= Math.min(Math.round(target * SINGLE_PAGE_TOLERANCE), WEBP_SAFE_MAX_HEIGHT)) {
      slices.push({ top: cursor, height: remaining })
      break
    }

    const idealCut = cursor + target
    let cut = Math.min(idealCut, cursor + WEBP_SAFE_MAX_HEIGHT, total)

    if (rowVariances && rowVariances.length >= total) {
      const low = Math.max(cursor + Math.round(target * (1 - BREAK_SEARCH_RATIO)), cursor + 1)
      const high = Math.min(cursor + Math.round(target * (1 + BREAK_SEARCH_RATIO)), cursor + WEBP_SAFE_MAX_HEIGHT, total - 1)
      let bestY = cut
      let bestScore = Number.POSITIVE_INFINITY
      for (let y = low; y <= high; y += 1) {
        const variance = rowVariances[y]
        // Prefer low variance; gently prefer cuts closer to the A4 target when equally flat.
        const distPenalty = (Math.abs(y - idealCut) / Math.max(1, searchRadius)) * 1.5
        const score = variance + distPenalty
        if (score < bestScore) {
          bestScore = score
          bestY = y
        }
      }
      cut = bestY
    }

    const height = Math.max(1, cut - cursor)
    slices.push({ top: cursor, height })
    cursor += height
  }

  return slices
}

/** Human-readable binary size label (KB / MB). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${Math.round(kb)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

/** Safe filename slug derived from a page title or URL host. */
export function captureDownloadSlug(title: string | undefined, fallback = 'webside-capture'): string {
  const cleaned = (title ?? '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return cleaned || fallback
}
