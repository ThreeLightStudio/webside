/** A rectangle in CSS pixels of the page's viewport. */
export type PickRect = { x: number; y: number; width: number; height: number }

export type PickViewport = { width: number; height: number }

/** What the picker could read about an element at the moment it was picked. */
export type PickedElement = {
  tag: string
  /** Explicit `role`, or the implicit one of common elements. */
  role?: string
  /** Accessible name: aria-label, alt, title, or the text of a link/button/heading. */
  name?: string
  /** Visible text, whitespace collapsed and cut. */
  text?: string
  id?: string
  testId?: string
  classes?: string[]
  /** CSS path from the nearest id (or up to six levels). */
  selector: string
  /** How many elements the selector matched when picked; 1 means unique. */
  selectorMatches: number
  /** Enclosing landmarks, outermost first, e.g. ["banner", "navigation “Main”"]. */
  landmarks: string[]
  /** Headings above it in the outline of the page, outermost first. */
  headings: string[]
  /** Inside a shadow root: the selector is only valid inside it. */
  inShadow?: true
  href?: string
  src?: string
}

export type PickResult =
  | { kind: 'element'; rect: PickRect; viewport: PickViewport; element: PickedElement }
  | { kind: 'region'; rect: PickRect; viewport: PickViewport; headings: string[]; within?: PickedElement }
  | { kind: 'cancel' }

export type Pick = Exclude<PickResult, { kind: 'cancel' }>

export type CaptureImageMeta = {
  type: string
  width: number
  height: number
  bytes: number
}

export type CaptureImageEntry = {
  imageId: string
  image: CaptureImageMeta
}

/**
 * A picked element/region, pasted image, or full-page capture kept with a memo.
 * The primary image lives in the image store under `imageId`; additional pages
 * (e.g. A4-split full-page captures) live in `extraImages`.
 */
export type MemoCapture = {
  kind: 'element' | 'region' | 'pasted' | 'fullpage'
  imageId: string
  /** What a person would call it, e.g. ‘Wireless earbuds’ link, Pasted image, or Full page. */
  title: string
  headings: string[]
  /** The element itself, or the one holding the region. May no longer match the page. */
  element?: PickedElement
  rect?: PickRect
  viewport?: PickViewport
  image: CaptureImageMeta
  /** Additional images beyond the first, in display order. Omitted for single-image captures. */
  extraImages?: CaptureImageEntry[]
}

/** Every image belonging to a capture, primary first. */
export function captureImageEntries(
  capture: { imageId: string; image: CaptureImageMeta; extraImages?: CaptureImageEntry[] }
): CaptureImageEntry[] {
  const first: CaptureImageEntry = { imageId: capture.imageId, image: capture.image }
  return capture.extraImages?.length ? [first, ...capture.extraImages] : [first]
}

/** Every image store id referenced by a capture. */
export function captureImageIds(
  capture: { imageId: string; extraImages?: CaptureImageEntry[] }
): string[] {
  return capture.extraImages?.length
    ? [capture.imageId, ...capture.extraImages.map((entry) => entry.imageId)]
    : [capture.imageId]
}

export type PickerLabels = { hint: string }
