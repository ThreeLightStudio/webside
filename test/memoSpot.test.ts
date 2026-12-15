import { describe, expect, it } from 'vitest'
import { jumpNotice, spotOf } from '../src/memoSpot'

const position = { scrollY: 1200, pageHeight: 9000, viewportHeight: 800, anchorText: 'A heading', quotePrefix: 'before ', quoteSuffix: ' after' }
const elementCapture = {
  kind: 'element' as const,
  imageId: 'img-1',
  title: '‘Save’ button',
  headings: ['Settings'],
  element: { tag: 'button', selector: '#save-btn', selectorMatches: 1, text: 'Save', landmarks: [], headings: ['Settings'] },
  rect: { x: 10, y: 20, width: 80, height: 32 },
  viewport: { width: 1200, height: 800 },
  image: { type: 'image/webp', width: 160, height: 64, bytes: 1000 }
}

describe('spotOf', () => {
  it('gives nothing for a memo with neither a quote, picked element nor position', () => {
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

  it('includes a picked element selector and text, even without a saved position', () => {
    expect(spotOf({ capture: elementCapture })).toEqual({ selector: '#save-btn', elementText: 'Save' })
    expect(spotOf({ capture: elementCapture, position })).toEqual({
      selector: '#save-btn', elementText: 'Save', anchorText: 'A heading', scrollY: 1200, pageHeight: 9000, viewportHeight: 800
    })
  })

  it('omits a selector that lives inside a shadow root', () => {
    const shadowCapture = { ...elementCapture, element: { ...elementCapture.element, inShadow: true as const } }
    expect(spotOf({ capture: shadowCapture })).toBeUndefined()
    expect(spotOf({ capture: shadowCapture, position })).toEqual({
      anchorText: 'A heading', scrollY: 1200, pageHeight: 9000, viewportHeight: 800
    })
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
