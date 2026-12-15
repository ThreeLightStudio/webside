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

/**
 * A picked element/region or pasted image kept with a memo. The image itself
 * lives in the image store under `imageId`; everything here is what was true
 * when it was attached.
 */
export type MemoCapture = {
  kind: 'element' | 'region' | 'pasted'
  imageId: string
  /** What a person would call it, e.g. ‘Wireless earbuds’ link, or Pasted image. */
  title: string
  headings: string[]
  /** The element itself, or the one holding the region. May no longer match the page. */
  element?: PickedElement
  rect?: PickRect
  viewport?: PickViewport
  image: { type: string; width: number; height: number; bytes: number }
}

export type PickerLabels = { hint: string }
