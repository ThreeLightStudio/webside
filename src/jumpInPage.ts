import type { JumpOutcome, MemoSpot } from './memoSpot'

export type JumpStyle = {
  light: { background: string }
  dark: { background: string; color: string }
  visibleMs: number
}

/**
 * Scrolls the page to where a memo was written and, when its quote is found,
 * marks the quote for a moment. Runs inside the page, so it must not reference
 * anything outside its body.
 */
export function jumpInPage(spot: MemoSpot, style: JumpStyle): JumpOutcome {
  const HIGHLIGHT_NAME = 'webside-spot'
  const STYLE_ID = 'webside-spot-style'
  const strip = (text: string) => text.replace(/\s+/g, '')
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const scrollTo = (top: number) => window.scrollTo({ top: Math.max(0, top), behavior: calm ? 'auto' : 'smooth' })

  // The page's text with all white space taken out, so a quote matches however
  // the page breaks its lines and blocks; `starts` maps back to the text nodes.
  const nodes: Text[] = []
  const starts: number[] = []
  let haystack = ''
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!parent || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'TEMPLATE'].includes(parent.tagName)) continue
    const stripped = strip(node.textContent ?? '')
    if (!stripped) continue
    nodes.push(node as Text)
    starts.push(haystack.length)
    haystack += stripped
  }

  /** The node and offset of the `index`th character that is not white space. */
  const locate = (index: number): { node: Text; offset: number } | undefined => {
    let low = 0
    let high = nodes.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if ((starts[middle] ?? 0) <= index) low = middle
      else high = middle - 1
    }
    const node = nodes[low]
    if (!node) return undefined
    let remaining = index - (starts[low] ?? 0)
    const data = node.data
    for (let offset = 0; offset < data.length; offset += 1) {
      if (/\s/.test(data.charAt(offset))) continue
      if (remaining === 0) return { node, offset }
      remaining -= 1
    }
    return undefined
  }

  /** The first place the text shows on the page, preferring one that follows `before`. */
  const find = (text: string, before = ''): Range | undefined => {
    const needle = strip(text)
    if (!needle) return undefined
    const lead = strip(before)
    let fallback: Range | undefined
    for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + 1)) {
      const from = locate(at)
      const to = locate(at + needle.length - 1)
      if (!from || !to) continue
      const range = document.createRange()
      range.setStart(from.node, from.offset)
      range.setEnd(to.node, to.offset + 1)
      // Text that takes no room (hidden menus, collapsed sections) is not a place to go.
      if (range.getClientRects().length === 0) continue
      if (!lead || haystack.slice(Math.max(0, at - lead.length), at) === lead) return range
      fallback ??= range
    }
    return fallback
  }

  const mark = (range: Range) => {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return
    // Light text means a dark page, where the mark brings its own text colour.
    const channels = getComputedStyle(range.startContainer.parentElement ?? document.body).color.match(/\d+(\.\d+)?/g)?.map(Number) ?? [0, 0, 0]
    const light = (0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)) / 255 > 0.6
    const rule = light
      ? `::highlight(${HIGHLIGHT_NAME}) { background-color: ${style.dark.background}; color: ${style.dark.color}; }`
      : `::highlight(${HIGHLIGHT_NAME}) { background-color: ${style.light.background}; }`
    document.getElementById(STYLE_ID)?.remove()
    const sheet = document.createElement('style')
    sheet.id = STYLE_ID
    sheet.textContent = rule
    document.head.append(sheet)
    const highlight = new Highlight(range)
    CSS.highlights.set(HIGHLIGHT_NAME, highlight)
    setTimeout(() => {
      // A later jump has its own mark and its own timer.
      if (CSS.highlights.get(HIGHLIGHT_NAME) !== highlight) return
      CSS.highlights.delete(HIGHLIGHT_NAME)
      sheet.remove()
    }, style.visibleMs)
  }

  const ratioScrollTop = (): number | undefined => {
    if (spot.scrollY === undefined || spot.pageHeight === undefined || spot.viewportHeight === undefined) return undefined
    const scroller = document.scrollingElement ?? document.documentElement
    const before = spot.pageHeight - spot.viewportHeight
    const now = scroller.scrollHeight - window.innerHeight
    return before > 0 ? (spot.scrollY / before) * now : 0
  }

  /** Finds a visible element matching a picked selector, disambiguating repeats by text or scroll position. */
  const findElement = (selector: string, expectedText?: string): Element | undefined => {
    let matched: Element[]
    try {
      matched = Array.from(document.querySelectorAll(selector))
    } catch {
      return undefined
    }
    const visible = matched.filter((element) => {
      const rect = element.getBoundingClientRect()
      return (rect.width > 0 || rect.height > 0) && element.getClientRects().length > 0
    })
    if (visible.length === 0) return undefined
    if (visible.length === 1) return visible[0]
    if (expectedText) {
      const needle = strip(expectedText)
      if (needle) {
        const exact = visible.find((element) => strip(element.textContent ?? '') === needle)
        if (exact) return exact
        const partial = visible.find((element) => strip(element.textContent ?? '').includes(needle))
        if (partial) return partial
      }
    }
    const targetTop = ratioScrollTop()
    if (targetTop !== undefined) {
      let closest = visible[0]
      let bestDistance = Infinity
      for (const element of visible) {
        const elementTop = window.scrollY + element.getBoundingClientRect().top - window.innerHeight / 3
        const distance = Math.abs(elementTop - targetTop)
        if (distance < bestDistance) {
          bestDistance = distance
          closest = element
        }
      }
      return closest
    }
    return visible[0]
  }

  try {
    const quoteRange = spot.quote ? find(spot.quote, spot.quotePrefix) : undefined
    if (quoteRange) {
      // The sentence lands a third of the way down the view.
      scrollTo(window.scrollY + quoteRange.getBoundingClientRect().top - window.innerHeight / 3)
      mark(quoteRange)
      return { reached: 'quote', quoteMissing: false }
    }
    const quoteMissing = Boolean(spot.quote)
    const pickedElement = spot.selector ? findElement(spot.selector, spot.elementText) : undefined
    if (pickedElement) {
      scrollTo(window.scrollY + pickedElement.getBoundingClientRect().top - window.innerHeight / 3)
      return { reached: 'near', quoteMissing }
    }
    const anchorRange = spot.anchorText ? find(spot.anchorText) : undefined
    if (anchorRange) {
      // The anchor was the text at the top of the view.
      scrollTo(window.scrollY + anchorRange.getBoundingClientRect().top - 12)
      return { reached: 'near', quoteMissing }
    }
    const targetTop = ratioScrollTop()
    if (targetTop !== undefined) {
      // The same share of the way down, since the page or the window may have changed size.
      scrollTo(targetTop)
      return { reached: 'near', quoteMissing }
    }
    return { reached: 'none', quoteMissing }
  } catch {
    return { reached: 'none', quoteMissing: Boolean(spot.quote) }
  }
}
