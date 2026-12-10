import { describe, expect, it } from 'vitest'
import { isMemoPosition, MAX_ANCHOR_TEXT_CHARS, MAX_QUOTE_CONTEXT_CHARS, pickPosition, positionForSave, toMemoPosition } from '../src/memoPosition'

const base = { scrollY: 1200, pageHeight: 9000, viewportHeight: 800 }

describe('toMemoPosition', () => {
  it('keeps whole pixels, collapses the text, and keeps the space next to the quote', () => {
    expect(toMemoPosition({ scrollY: 1200.4, pageHeight: 9000.6, viewportHeight: 800, anchorText: '  A heading\n\n  and   more ', quotePrefix: 'said that ', quoteSuffix: ' and left.' })).toEqual({
      scrollY: 1200, pageHeight: 9001, viewportHeight: 800, anchorText: 'A heading and more', quotePrefix: 'said that ', quoteSuffix: ' and left.'
    })
  })

  it('leaves out text that is empty or not text', () => {
    expect(toMemoPosition({ ...base, anchorText: '   ', quotePrefix: 3 })).toEqual(base)
  })

  it('cuts the anchor and suffix from the start and the prefix from the end', () => {
    const long = `${'a'.repeat(200)}END`
    const position = toMemoPosition({ ...base, anchorText: long, quotePrefix: long, quoteSuffix: long })
    expect(position?.anchorText).toBe('a'.repeat(MAX_ANCHOR_TEXT_CHARS))
    expect(position?.quoteSuffix).toBe('a'.repeat(MAX_QUOTE_CONTEXT_CHARS))
    expect(position?.quotePrefix).toHaveLength(MAX_QUOTE_CONTEXT_CHARS)
    expect(position?.quotePrefix?.endsWith('END')).toBe(true)
  })

  it.each([
    ['nothing', undefined],
    ['a string', 'top'],
    ['a missing height', { scrollY: 0, viewportHeight: 800 }],
    ['a negative offset', { ...base, scrollY: -1 }],
    ['an infinite height', { ...base, pageHeight: Infinity }]
  ])('gives no position for %s', (_name, raw) => {
    expect(toMemoPosition(raw)).toBeUndefined()
  })
})

describe('isMemoPosition', () => {
  it('accepts a bare and a full position', () => {
    expect(isMemoPosition(base)).toBe(true)
    expect(isMemoPosition({ ...base, anchorText: 'a', quotePrefix: 'b', quoteSuffix: 'c' })).toBe(true)
  })

  it('rejects a broken one', () => {
    expect(isMemoPosition(null)).toBe(false)
    expect(isMemoPosition({ ...base, scrollY: '10' })).toBe(false)
    expect(isMemoPosition({ ...base, anchorText: 5 })).toBe(false)
  })
})

describe('positionForSave', () => {
  const read = { ...base, anchorText: 'A heading', quotePrefix: 'before', quoteSuffix: 'after' }

  it('keeps the text around the quote only when the quote is saved', () => {
    expect(positionForSave(read, 'the quote')).toEqual(read)
    expect(positionForSave(read, undefined)).toEqual({ ...base, anchorText: 'A heading' })
  })

  it('saves nothing when the page gave no position', () => {
    expect(positionForSave(undefined, 'the quote')).toBeUndefined()
  })
})

describe('pickPosition', () => {
  it('drops fields it does not know', () => {
    expect(pickPosition({ ...base, anchorText: 'a', extra: 1 } as never)).toEqual({ ...base, anchorText: 'a' })
  })
})
