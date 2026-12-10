import { jumpInPage } from './jumpInPage'
import { MAX_ANCHOR_TEXT_CHARS, MAX_QUOTE_CONTEXT_CHARS, toMemoPosition } from './memoPosition'
import type { MemoPosition } from './memoPosition'
import { SPOT_HIGHLIGHT } from './memoSpot'
import type { JumpOutcome, MemoSpot } from './memoSpot'
import { openableTarget } from './pageRules'
import { isAccessBlockable, originPatternForUrl } from './siteAccess'
import type { ActiveTab } from './types'

function hasChromeTabs() {
  return typeof chrome !== 'undefined' && Boolean(chrome.tabs)
}

/** Outside the extension (the Vite dev server) the page itself stands in for the tab. */
function fallbackTab(): ActiveTab {
  return { title: document.title, url: window.location.href }
}

function toActiveTab(tab: chrome.tabs.Tab): ActiveTab {
  const url = tab.url || 'chrome://newtab/'
  return { ...(tab.id != null ? { tabId: tab.id } : {}), title: tab.title || url, url }
}

export async function getActiveTab(): Promise<ActiveTab> {
  if (!hasChromeTabs()) return fallbackTab()
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
  return tabs[0] ? toActiveTab(tabs[0]) : fallbackTab()
}

/** Follows the tab in view: switching tabs, navigating, and moving between windows. */
export function subscribeToActiveTab(onChange: (tab: ActiveTab) => void): () => void {
  if (!hasChromeTabs()) return () => {}

  const refresh = () => { void getActiveTab().then(onChange).catch(() => {}) }
  const onUpdated = (_tabId: number, changeInfo: chrome.tabs.TabChangeInfo) => {
    if (changeInfo.url !== undefined || changeInfo.title !== undefined || changeInfo.status === 'complete') refresh()
  }
  const onFocusChanged = () => refresh()

  chrome.tabs.onActivated.addListener(refresh)
  chrome.tabs.onUpdated.addListener(onUpdated)
  chrome.windows?.onFocusChanged.addListener(onFocusChanged)
  return () => {
    chrome.tabs.onActivated.removeListener(refresh)
    chrome.tabs.onUpdated.removeListener(onUpdated)
    chrome.windows?.onFocusChanged.removeListener(onFocusChanged)
  }
}

export type PageContext = {
  selectedText?: string
  /** Where the page was scrolled to when it was read. */
  position?: MemoPosition
  /** Reading was refused on a normal web page: the user could allow it for this site. */
  blocked?: true
}

export const MAX_SELECTED_TEXT_CHARS = 8000
const PAGE_CONTEXT_TIMEOUT_MS = 1500

type RawPageContext = {
  selectedText: string
  position?: { scrollY: number; pageHeight: number; viewportHeight: number; anchorText?: string; quotePrefix?: string; quoteSuffix?: string }
}

/** Runs inside the page, so it must not reference anything outside its body. */
function collectPageContext(maxSelectedChars: number, maxAnchorChars: number, maxContextChars: number): RawPageContext {
  const selection = window.getSelection()
  const selected = selection?.toString() ?? ''
  const selectedText = selected.trim().slice(0, maxSelectedChars)

  // The position is extra: a page that breaks any of this still gives its selection.
  try {
    const scroller = document.scrollingElement ?? document.documentElement
    const viewportHeight = window.innerHeight
    const position: NonNullable<RawPageContext['position']> = { scrollY: window.scrollY, pageHeight: scroller.scrollHeight, viewportHeight }

    // The anchor: the first block of text that starts in the upper half of the
    // view. Bars that stay in place while the page scrolls say nothing about where.
    const staysInPlace = (element: Element) => {
      for (let node: Element | null = element; node && node !== document.documentElement; node = node.parentElement) {
        const placed = getComputedStyle(node).position
        if (placed === 'fixed' || placed === 'sticky') return true
      }
      return false
    }
    const ownText = (element: Element) => Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()))
    let fallback: string | undefined
    const seen = new Set<Element>()
    search: for (let y = 12; y < viewportHeight / 2; y += 24) {
      for (const x of [window.innerWidth / 2, window.innerWidth / 3]) {
        const hit = document.elementFromPoint(x, y)
        if (!hit || hit === document.body || hit === document.documentElement) continue
        let block: Element = hit
        let climbed = false
        while (block.parentElement && getComputedStyle(block).display.startsWith('inline')) {
          block = block.parentElement
          climbed = true
        }
        if (seen.has(block)) continue
        seen.add(block)
        // A block hit between its children is a container, not a paragraph.
        if (!climbed && !ownText(block)) continue
        const blockText = (block.textContent ?? '').replace(/\s+/g, ' ').trim()
        if (blockText.length < 12 || staysInPlace(block)) continue
        if (block.getBoundingClientRect().top >= 0) {
          position.anchorText = blockText.slice(0, maxAnchorChars)
          break search
        }
        // A long paragraph that began above the view is still better than nothing.
        fallback ??= blockText.slice(0, maxAnchorChars)
      }
    }
    position.anchorText ??= fallback

    if (selectedText && selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      if (range.startContainer.nodeType === Node.TEXT_NODE) {
        // Space the selection began with was trimmed from the quote: it still separates the two.
        position.quotePrefix = (range.startContainer.textContent ?? '').slice(0, range.startOffset).slice(-maxContextChars * 2) + (/^\s/.test(selected) ? ' ' : '')
      }
      if (range.endContainer.nodeType === Node.TEXT_NODE) {
        position.quoteSuffix = (/\s$/.test(selected) ? ' ' : '') + (range.endContainer.textContent ?? '').slice(range.endOffset).slice(0, maxContextChars * 2)
      }
    }
    return { selectedText, position }
  } catch {
    return { selectedText }
  }
}

/**
 * Reads the selection and the scroll position from the tab being annotated. Pages that refuse script
 * injection (chrome://, the Web Store, PDFs, …) simply yield no extra context:
 * saving a memo must never depend on this. A refusal on a normal web page
 * (no activeTab grant, no site access) is reported as `blocked`.
 */
export async function readPageContext(tabId: number | undefined, url?: string): Promise<PageContext> {
  if (tabId == null || typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return {}
  try {
    const injection = chrome.scripting.executeScript({ target: { tabId }, func: collectPageContext, args: [MAX_SELECTED_TEXT_CHARS, MAX_ANCHOR_TEXT_CHARS, MAX_QUOTE_CONTEXT_CHARS] })
    const timeout = new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), PAGE_CONTEXT_TIMEOUT_MS) })
    const results = await Promise.race([injection, timeout])
    const result = results?.[0]?.result
    if (!result) return {}
    const position = toMemoPosition(result.position)
    return {
      ...(typeof result.selectedText === 'string' && result.selectedText ? { selectedText: result.selectedText } : {}),
      ...(position ? { position } : {})
    }
  } catch {
    return isAccessBlockable(url) ? { blocked: true } : {}
  }
}

/**
 * Scrolls the tab to where a memo was written. Resolves to nothing when the
 * tab cannot be reached (no access, a page that refuses scripts, a timeout),
 * so the caller can fall back to opening the page.
 */
export async function jumpToSpot(tabId: number | undefined, spot: MemoSpot): Promise<JumpOutcome | undefined> {
  if (tabId == null || typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return undefined
  try {
    const injection = chrome.scripting.executeScript({ target: { tabId }, func: jumpInPage, args: [spot, SPOT_HIGHLIGHT] })
    const timeout = new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), PAGE_CONTEXT_TIMEOUT_MS) })
    const results = await Promise.race([injection, timeout])
    const result = results?.[0]?.result
    if (!result || (result.reached !== 'quote' && result.reached !== 'near' && result.reached !== 'none')) return undefined
    return { reached: result.reached, quoteMissing: result.quoteMissing === true }
  } catch {
    return undefined
  }
}

// ── Site access (optional host permissions) ─────────────────────────────────

const ALL_SITES = { origins: ['<all_urls>'] }

/** False in the Vite dev server, where there is no chrome.permissions. */
export function hasPermissionsApi() {
  return typeof chrome !== 'undefined' && Boolean(chrome.permissions)
}

export async function hasAllSitesAccess(): Promise<boolean> {
  if (!hasPermissionsApi()) return false
  try {
    return await chrome.permissions.contains(ALL_SITES)
  } catch {
    return false
  }
}

/** Call directly inside a click handler: Chrome needs the user gesture. */
export async function requestAllSitesAccess(): Promise<boolean> {
  if (!hasPermissionsApi()) return false
  try {
    return await chrome.permissions.request(ALL_SITES)
  } catch {
    return false
  }
}

export async function removeAllSitesAccess(): Promise<boolean> {
  if (!hasPermissionsApi()) return false
  try {
    return await chrome.permissions.remove(ALL_SITES)
  } catch {
    return false
  }
}

/** Asks for the site of `url` only. Call directly inside a click handler (no await before it). */
export function requestSiteAccess(url: string): Promise<boolean> {
  const pattern = originPatternForUrl(url)
  if (!pattern || !hasPermissionsApi()) return Promise.resolve(false)
  return chrome.permissions.request({ origins: [pattern] }).catch(() => false)
}

/** Calls back whenever site access is granted or removed, here or elsewhere. */
export function subscribeAccessChanges(onChange: () => void): () => void {
  if (!hasPermissionsApi() || !chrome.permissions.onAdded) return () => {}
  const { onAdded, onRemoved } = chrome.permissions
  onAdded.addListener(onChange)
  onRemoved.addListener(onChange)
  // The typings of these two events omit removeListener, which exists at runtime.
  return () => {
    ;(onAdded as unknown as chrome.events.Event<() => void>).removeListener(onChange)
    ;(onRemoved as unknown as chrome.events.Event<() => void>).removeListener(onChange)
  }
}

/**
 * Opens a page in a new browser tab. Only web pages and the new tab can be
 * opened; anything else resolves to false.
 */
export async function openPage(url: string): Promise<boolean> {
  const target = openableTarget(url)
  if (!target) return false
  try {
    if (hasChromeTabs()) {
      if (target === 'newtab') await chrome.tabs.create({ active: true })
      else await chrome.tabs.create({ url: target, active: true })
      return true
    }
    return Boolean(window.open(target === 'newtab' ? 'about:blank' : target, '_blank', 'noopener,noreferrer'))
  } catch {
    return false
  }
}
