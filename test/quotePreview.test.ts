import { describe, expect, it } from 'vitest'
import { quoteAfterDismiss, quoteAfterRead, quoteAfterSave, selectedTextForSave, UNREAD_QUOTE } from '../src/quotePreview'

describe('quote preview', () => {
  it('shows the selection that was read and saves exactly that', () => {
    const state = quoteAfterRead(UNREAD_QUOTE, 'a selected sentence')
    expect(state.text).toBe('a selected sentence')
    expect(selectedTextForSave(state, 'something selected later')).toBe('a selected sentence')
  })

  it('reads at save time only when the preview was never read', () => {
    expect(selectedTextForSave(UNREAD_QUOTE, 'read at save')).toBe('read at save')
    expect(selectedTextForSave(quoteAfterRead(UNREAD_QUOTE, undefined), 'read at save')).toBeUndefined()
  })

  it('hides the area when nothing is selected', () => {
    expect(quoteAfterRead(UNREAD_QUOTE, '   ').text).toBeUndefined()
    expect(quoteAfterRead(quoteAfterRead(UNREAD_QUOTE, 'x'), undefined).text).toBeUndefined()
  })

  it('attaches no quote after it was removed, until a different sentence is selected', () => {
    const shown = quoteAfterRead(UNREAD_QUOTE, 'first sentence')
    const removed = quoteAfterDismiss(shown)
    expect(selectedTextForSave(removed, 'first sentence')).toBeUndefined()
    // Focusing again with the same selection keeps it removed.
    expect(quoteAfterRead(removed, 'first sentence').text).toBeUndefined()
    // A different selection shows a new quote.
    expect(quoteAfterRead(removed, 'second sentence').text).toBe('second sentence')
    // Clearing the selection and selecting the sentence again shows it again.
    const cleared = quoteAfterRead(removed, undefined)
    expect(quoteAfterRead(cleared, 'first sentence').text).toBe('first sentence')
  })

  it('does not offer a saved quote again until the selection changes', () => {
    const saved = quoteAfterSave(quoteAfterRead(UNREAD_QUOTE, 'kept sentence'), 'kept sentence')
    expect(saved.text).toBeUndefined()
    expect(quoteAfterRead(saved, 'kept sentence').text).toBeUndefined()
    expect(selectedTextForSave(quoteAfterRead(saved, 'kept sentence'), 'kept sentence')).toBeUndefined()
    expect(quoteAfterRead(saved, 'another sentence').text).toBe('another sentence')
  })

  it('re-attaches the same text when the user makes a fresh selection gesture on the page', () => {
    // After dismissing with ×: untouched selection stays hidden, fresh selection (higher seq) attaches.
    const shown = quoteAfterRead(UNREAD_QUOTE, 'Search files (read-only)', 1)
    const dismissed = quoteAfterDismiss(shown)
    expect(quoteAfterRead(dismissed, 'Search files (read-only)', 1).text).toBeUndefined()
    expect(quoteAfterRead(dismissed, 'Search files (read-only)', 2).text).toBe('Search files (read-only)')

    // After saving (and optionally deleting): untouched selection stays hidden, fresh selection attaches.
    const shown2 = quoteAfterRead(UNREAD_QUOTE, 'Search files (read-only)', 3)
    const saved = quoteAfterSave(shown2, 'Search files (read-only)')
    expect(quoteAfterRead(saved, 'Search files (read-only)', 3).text).toBeUndefined()
    expect(quoteAfterRead(saved, 'Search files (read-only)', 5).text).toBe('Search files (read-only)')
  })
})
