/**
 * Where on the page a memo was written, kept so that opening the page from the
 * memo can return there. Read from the page together with the selection.
 */
export type MemoPosition = {
  /** How far the document was scrolled, in CSS pixels. */
  scrollY: number
  /** The document's full scrollable height at that moment. */
  pageHeight: number
  /** The height of the window's view at that moment. */
  viewportHeight: number
  /** The start of the text block nearest the top of the view. */
  anchorText?: string
  /** The text just before the quote, to tell a repeated sentence apart. It ends in a space unless the quote began inside a word. */
  quotePrefix?: string
  /** The text just after the quote. It begins with a space unless the quote ended inside a word. */
  quoteSuffix?: string
}

export const MAX_ANCHOR_TEXT_CHARS = 120
export const MAX_QUOTE_CONTEXT_CHARS = 40

function isSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function optionalText(value: unknown): boolean {
  return value === undefined || typeof value === 'string'
}

export function isMemoPosition(value: unknown): value is MemoPosition {
  if (!value || typeof value !== 'object') return false
  const position = value as Record<string, unknown>
  return isSize(position.scrollY) && isSize(position.pageHeight) && isSize(position.viewportHeight)
    && optionalText(position.anchorText) && optionalText(position.quotePrefix) && optionalText(position.quoteSuffix)
}

function startOfText(value: unknown, maxChars: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const collapsed = value.replace(/\s+/g, ' ').trim()
  return collapsed ? collapsed.slice(0, maxChars).trimEnd() : undefined
}

/**
 * The text on one side of a quote, cut on its far side. A space next to the
 * quote is kept: it tells whether the quote began or ended inside a word.
 */
function besideQuote(value: unknown, side: 'before' | 'after'): string | undefined {
  if (typeof value !== 'string') return undefined
  const collapsed = value.replace(/\s+/g, ' ')
  if (!collapsed.trim()) return undefined
  return side === 'before' ? collapsed.slice(-MAX_QUOTE_CONTEXT_CHARS).trimStart() : collapsed.slice(0, MAX_QUOTE_CONTEXT_CHARS).trimEnd()
}

/**
 * What the page reported, reduced to a position worth keeping: whole pixels,
 * text collapsed and cut to its limits. Anything malformed yields no position,
 * because saving a memo must never depend on it.
 */
export function toMemoPosition(raw: unknown): MemoPosition | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  if (!isSize(value.scrollY) || !isSize(value.pageHeight) || !isSize(value.viewportHeight)) return undefined
  const anchorText = startOfText(value.anchorText, MAX_ANCHOR_TEXT_CHARS)
  const quotePrefix = besideQuote(value.quotePrefix, 'before')
  const quoteSuffix = besideQuote(value.quoteSuffix, 'after')
  return {
    scrollY: Math.round(value.scrollY),
    pageHeight: Math.round(value.pageHeight),
    viewportHeight: Math.round(value.viewportHeight),
    ...(anchorText ? { anchorText } : {}),
    ...(quotePrefix ? { quotePrefix } : {}),
    ...(quoteSuffix ? { quoteSuffix } : {})
  }
}

/** The position for a memo saved with no quote: the text around a quote belongs to the quote. */
export function withoutQuoteContext(position: MemoPosition): MemoPosition {
  return {
    scrollY: position.scrollY,
    pageHeight: position.pageHeight,
    viewportHeight: position.viewportHeight,
    ...(position.anchorText !== undefined ? { anchorText: position.anchorText } : {})
  }
}

/** A copy that carries only the known fields. */
export function pickPosition(position: MemoPosition): MemoPosition {
  return {
    ...withoutQuoteContext(position),
    ...(position.quotePrefix !== undefined ? { quotePrefix: position.quotePrefix } : {}),
    ...(position.quoteSuffix !== undefined ? { quoteSuffix: position.quoteSuffix } : {})
  }
}

/** What a save attaches: the position read with the quote, without the quote's surroundings when no quote is saved. */
export function positionForSave(position: MemoPosition | undefined, selectedText: string | undefined): MemoPosition | undefined {
  if (!position) return undefined
  return selectedText ? position : withoutQuoteContext(position)
}
