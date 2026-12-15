import type { PageMemo } from './types'

/**
 * What is known about where a memo was written, in the form the page script
 * takes: the quote to look for first, then a picked element, then the text
 * that was near the top of the view, then how far the page was scrolled.
 */
export type MemoSpot = {
  quote?: string
  quotePrefix?: string
  quoteSuffix?: string
  /** CSS selector of a picked element or region container (outside Shadow DOM). */
  selector?: string
  /** Visible text of the picked element, to tell repeated selector matches apart. */
  elementText?: string
  anchorText?: string
  scrollY?: number
  pageHeight?: number
  viewportHeight?: number
}

/** How a jump ended: at the quote, near where the memo was written, or nowhere. */
export type JumpOutcome = {
  reached: 'quote' | 'near' | 'none'
  /** The memo has a quote and it is no longer on the page. */
  quoteMissing: boolean
}

/** The spot of a memo, or nothing when it has no quote, picked element or saved position. */
export function spotOf(memo: Pick<PageMemo, 'selectedText' | 'position' | 'capture'>): MemoSpot | undefined {
  const quote = memo.selectedText?.trim() ? memo.selectedText : undefined
  const element = memo.capture?.element
  const selector = element && !element.inShadow && element.selector.trim() ? element.selector.trim() : undefined
  const elementText = selector && element?.text?.trim() ? element.text.trim() : undefined
  const position = memo.position
  if (!quote && !selector && !position) return undefined
  return {
    ...(quote ? { quote } : {}),
    // The text around a quote means something only with the quote.
    ...(quote && position?.quotePrefix ? { quotePrefix: position.quotePrefix } : {}),
    ...(quote && position?.quoteSuffix ? { quoteSuffix: position.quoteSuffix } : {}),
    ...(selector ? { selector } : {}),
    ...(elementText ? { elementText } : {}),
    ...(position?.anchorText ? { anchorText: position.anchorText } : {}),
    ...(position ? { scrollY: position.scrollY, pageHeight: position.pageHeight, viewportHeight: position.viewportHeight } : {})
  }
}

export const SPOT_HIGHLIGHT = {
  /** The highlighter on a light page: the page's own text colour stays. */
  light: { background: '#FFE14D' },
  /** On a dark page the mark carries its own dark text. */
  dark: { background: '#F2D55C', color: '#2A2200' },
  visibleMs: 2500
} as const

/** The message to show after a jump, if any: only a quote that is gone needs words. */
export function jumpNotice(outcome: JumpOutcome): 'quoteGone' | 'quoteGoneNear' | undefined {
  if (!outcome.quoteMissing) return undefined
  return outcome.reached === 'near' ? 'quoteGoneNear' : 'quoteGone'
}
