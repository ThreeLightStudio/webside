/**
 * The quote shown above the input ("붙을 인용"). It is read when the input gains
 * focus or the panel becomes visible, and the memo is saved with exactly what
 * is shown. Pure state transitions; reading the page happens elsewhere.
 */
export type QuotePreviewState = {
  /** True once the page's selection has been read for the current page. */
  read: boolean
  /** The quote that will be attached; undefined when none is shown. */
  text?: string
  /** Page selectionchange sequence when `text` was read. */
  seq?: number
  /**
   * A quote the user removed, or one already saved with a memo; it stays
   * hidden until the page selection changes, so the same untouched selection is not attached twice.
   */
  dismissedText?: string
  /** Page selectionchange sequence when `dismissedText` was dismissed or saved. */
  dismissedSeq?: number
}

export const UNREAD_QUOTE: QuotePreviewState = { read: false }

export function quoteAfterRead(
  state: QuotePreviewState,
  selectedText: string | undefined,
  selectionSeq?: number
): QuotePreviewState {
  const selection = selectedText?.trim() ? selectedText : undefined
  if (!selection) return { read: true }
  const sameDismissedText = selection === state.dismissedText
  const sameSelectionInstance =
    selectionSeq === undefined || state.dismissedSeq === undefined || selectionSeq === state.dismissedSeq
  if (sameDismissedText && sameSelectionInstance) {
    return {
      read: true,
      dismissedText: state.dismissedText,
      ...(state.dismissedSeq !== undefined ? { dismissedSeq: state.dismissedSeq } : {})
    }
  }
  return {
    read: true,
    text: selection,
    ...(selectionSeq !== undefined ? { seq: selectionSeq } : {})
  }
}

export function quoteAfterDismiss(state: QuotePreviewState): QuotePreviewState {
  const dismissedText = state.text ?? state.dismissedText
  const dismissedSeq = state.text ? state.seq : state.dismissedSeq
  return {
    read: true,
    ...(dismissedText ? { dismissedText } : {}),
    ...(dismissedText && dismissedSeq !== undefined ? { dismissedSeq } : {})
  }
}

/** After a save: the quote it took is used up until the page's selection changes. */
export function quoteAfterSave(
  state: QuotePreviewState,
  savedText: string | undefined,
  savedSeq?: number
): QuotePreviewState {
  const used = savedText ?? state.dismissedText
  const usedSeq = savedSeq ?? (savedText ? state.seq : state.dismissedSeq)
  return {
    read: true,
    ...(used ? { dismissedText: used } : {}),
    ...(used && usedSeq !== undefined ? { dismissedSeq: usedSeq } : {})
  }
}

/** What a save attaches: the preview as shown, or a fresh read when no preview was ever read. */
export function selectedTextForSave(state: QuotePreviewState, readAtSave: string | undefined): string | undefined {
  return state.read ? state.text : readAtSave
}
