import { describe, expect, it } from 'vitest'
import { jumpNotice, spotOf } from '../src/memoSpot'

const position = { scrollY: 1200, pageHeight: 9000, viewportHeight: 800, anchorText: 'A heading', quotePrefix: 'before ', quoteSuffix: ' after' }

describe('spotOf', () => {
  it('gives nothing for a memo with neither a quote nor a position', () => {
    expect(spotOf({})).toBeUndefined()
    expect(spotOf({ selectedText: '  ' })).toBeUndefined()
  })

  it('gives the quote alone for a memo saved before positions were kept', () => {
    expect(spotOf({ selectedText: 'quoted' })).toEqual({ quote: 'quoted' })
  })

  it('gives the quote with its surroundings and the saved place', () => {
    expect(spotOf({ selectedText: 'quoted', position })).toEqual({
      quote: 'quoted', quotePrefix: 'before ', quoteSuffix: ' after', anchorText: 'A heading', scrollY: 1200, pageHeight: 9000, viewportHeight: 800
    })
  })

  it('leaves the surroundings out when there is no quote', () => {
    expect(spotOf({ position })).toEqual({ anchorText: 'A heading', scrollY: 1200, pageHeight: 9000, viewportHeight: 800 })
  })
})

describe('jumpNotice', () => {
  it('says nothing when the quote was found or there was none', () => {
    expect(jumpNotice({ reached: 'quote', quoteMissing: false })).toBeUndefined()
    expect(jumpNotice({ reached: 'near', quoteMissing: false })).toBeUndefined()
  })

  it('says the quote is gone, and whether the page moved near the place', () => {
    expect(jumpNotice({ reached: 'near', quoteMissing: true })).toBe('quoteGoneNear')
    expect(jumpNotice({ reached: 'none', quoteMissing: true })).toBe('quoteGone')
  })
})
