import { describe, expect, it } from 'vitest'
import { quoteDirective, urlAtQuote } from '../src/textFragment'

const at = { scrollY: 0, pageHeight: 3000, viewportHeight: 800 }

describe('quoteDirective', () => {
  it('matches a sentence as it is', () => {
    expect(quoteDirective('A memo stays with the page it was written on.')).toBe('text=A%20memo%20stays%20with%20the%20page%20it%20was%20written%20on.')
  })

  it('escapes the characters a directive gives meaning to', () => {
    expect(quoteDirective('well-known, tried & tested sentences here')).toBe('text=well%2Dknown%2C%20tried%20%26%20tested%20sentences%20here')
  })

  it('adds the words around a short quote, dropping the far word that may be cut', () => {
    const position = { ...at, quotePrefix: 'cut the notes say ', quoteSuffix: ' and then more wor' }
    expect(quoteDirective('very little', position)).toBe('text=the%20notes%20say-,very%20little,-and%20then%20more')
  })

  it('leaves the surroundings out of a quote long enough to stand alone', () => {
    const position = { ...at, quotePrefix: 'the notes say ', quoteSuffix: ' and then more' }
    expect(quoteDirective('a sentence that is long enough to be found once', position)).toBe('text=a%20sentence%20that%20is%20long%20enough%20to%20be%20found%20once')
  })

  it('completes words the selection cut through', () => {
    const position = { ...at, quotePrefix: 'Web Annotation can b', quoteSuffix: 'h (or as an alternative to)' }
    expect(quoteDirective('e used in conjunction wit', position)).toBe('text=Annotation%20can-,be%20used%20in%20conjunction%20with,-(or%20as%20an')
  })

  it('matches text across blocks from its first words to its last', () => {
    expect(quoteDirective('First paragraph ends here.\n\nSecond paragraph ends there.')).toBe('text=First%20paragraph%20ends%20here.,Second%20paragraph%20ends%20there.')
  })

  it('gives a long quote by its two ends, on whole words', () => {
    const long = `Opening words of the quote ${'filler '.repeat(60)}and its closing words`
    const directive = quoteDirective(long) ?? ''
    const [start, end] = directive.slice('text='.length).split(',').map(decodeURIComponent)
    expect(long.startsWith(`${start} `)).toBe(true)
    expect(long.endsWith(` ${end}`)).toBe(true)
    expect(directive.length).toBeLessThan(200)
  })

  it('gives nothing for an empty quote', () => {
    expect(quoteDirective(' \n ')).toBeUndefined()
  })
})

describe('urlAtQuote', () => {
  it('leaves a memo without a quote at its address', () => {
    expect(urlAtQuote('https://example.com/a', undefined)).toBe('https://example.com/a')
  })

  it('adds the quote to the address, after a fragment that is already there', () => {
    expect(urlAtQuote('https://example.com/a?b=1', 'quoted words')).toBe('https://example.com/a?b=1#:~:text=quoted%20words')
    expect(urlAtQuote('https://example.com/a#part', 'quoted words')).toBe('https://example.com/a#part:~:text=quoted%20words')
  })

  it.each([
    ['a hash route', 'https://example.com/#/inbox'],
    ['a hashbang route', 'https://example.com/#!/inbox'],
    ['an address that already has a directive', 'https://example.com/a#:~:text=other'],
    ['a page that is not on the web', 'chrome://newtab/'],
    ['something that is not an address', 'not a url']
  ])('leaves %s alone', (_name, url) => {
    expect(urlAtQuote(url, 'quoted words')).toBe(url)
  })
})
