import type { MemoPosition } from './memoPosition'

/**
 * Builds the address that opens a page at a memo's quote, using a text
 * fragment (`#:~:text=`): the browser scrolls to the sentence and marks it,
 * with no script and no extra permission. When the sentence is no longer on
 * the page the browser simply opens the page as usual.
 */

/** A quote this short may well appear twice: the words around it are added to tell which. */
const AMBIGUOUS_BELOW_CHARS = 30
/** Past this the quote is given by its two ends, which also keeps the address short. */
const MAX_EXACT_CHARS = 300
const MAX_EDGE_CHARS = 60
const MAX_CONTEXT_WORDS = 3

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** `-`, `,` and `&` have a meaning inside a text directive, so all three are escaped. */
function encode(text: string): string {
  return encodeURIComponent(text).replace(/-/g, '%2D')
}

function words(text: string): string[] {
  return Array.from(new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text), (part) => part.segment)
}

/** Whole words from one end of the text, up to the limit: a match must start and end on a word. */
function edge(text: string, from: 'start' | 'end'): string {
  const parts = from === 'start' ? words(text) : words(text).reverse()
  const kept: string[] = []
  let length = 0
  for (const part of parts) {
    if (kept.length > 0 && length + part.length > MAX_EDGE_CHARS) break
    kept.push(part)
    length += part.length
  }
  return (from === 'start' ? kept : kept.reverse()).join('').trim()
}

/**
 * The rest of a word the selection cut through. The saved text around a quote
 * keeps its space next to the quote, so no space there means the quote began
 * or ended inside a word.
 */
function wordPieceBefore(prefix: string): string {
  return prefix === '' || prefix.endsWith(' ') ? '' : prefix.slice(prefix.lastIndexOf(' ') + 1)
}

function wordPieceAfter(suffix: string): string {
  if (suffix === '' || suffix.startsWith(' ')) return ''
  const space = suffix.indexOf(' ')
  return space < 0 ? suffix : suffix.slice(0, space)
}

/** The words next to the quote. The far word may have been cut when it was saved, so it is dropped. */
function contextBefore(prefix: string): string {
  return prefix.trim().split(' ').slice(1).slice(-MAX_CONTEXT_WORDS).join(' ')
}

function contextAfter(suffix: string): string {
  return suffix.trim().split(' ').slice(0, -1).slice(0, MAX_CONTEXT_WORDS).join(' ')
}

/** The `text=` directive for a quote, or nothing when the quote is empty. */
export function quoteDirective(selectedText: string, position?: MemoPosition): string | undefined {
  // A line break or a tab in a selection is a boundary between blocks or cells.
  const lines = selectedText.split(/[\n\t]+/).map(collapse).filter(Boolean)
  const first = lines[0]
  const last = lines[lines.length - 1]
  if (first === undefined || last === undefined) return undefined

  const prefix = position?.quotePrefix ?? ''
  const suffix = position?.quoteSuffix ?? ''
  const pieceBefore = wordPieceBefore(prefix)
  const pieceAfter = wordPieceAfter(suffix)

  if (lines.length === 1) {
    const exact = `${pieceBefore}${first}${pieceAfter}`
    if (exact.length <= MAX_EXACT_CHARS) {
      const ambiguous = exact.length < AMBIGUOUS_BELOW_CHARS
      const before = ambiguous ? contextBefore(prefix.slice(0, prefix.length - pieceBefore.length)) : ''
      const after = ambiguous ? contextAfter(suffix.slice(pieceAfter.length)) : ''
      return `text=${before ? `${encode(before)}-,` : ''}${encode(exact)}${after ? `,-${encode(after)}` : ''}`
    }
  }
  // Text that spans blocks, or is long, is matched from its first words to its last.
  const start = edge(`${pieceBefore}${first}`, 'start')
  const end = edge(`${last}${pieceAfter}`, 'end')
  return start && end ? `text=${encode(start)},${encode(end)}` : undefined
}

/**
 * The address to open for a memo: the page at its quote when it has one.
 * Addresses that route by their fragment (`#/…`, `#!…`) are left alone, since
 * adding to the fragment could change which screen they show.
 */
export function urlAtQuote(url: string, selectedText: string | undefined, position?: MemoPosition): string {
  if (!selectedText) return url
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return url
  const hashAt = url.indexOf('#')
  const hash = hashAt < 0 ? '' : url.slice(hashAt + 1)
  if (hash.startsWith('/') || hash.startsWith('!') || hash.includes(':~:')) return url
  const directive = quoteDirective(selectedText, position)
  if (!directive) return url
  return `${hashAt < 0 ? url : url.slice(0, hashAt)}#${hash}:~:${directive}`
}
