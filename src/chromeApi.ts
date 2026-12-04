import { openableTarget } from './pageRules'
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
}

export const MAX_SELECTED_TEXT_CHARS = 8000
const PAGE_CONTEXT_TIMEOUT_MS = 1500

/** Runs inside the page, so it must not reference anything outside its body. */
function collectPageContext(maxSelectedChars: number): { selectedText: string } {
  const selectedText = (window.getSelection()?.toString() ?? '').trim().slice(0, maxSelectedChars)
  return { selectedText }
}

/**
 * Reads the selection from the tab being annotated. Pages that refuse script
 * injection (chrome://, the Web Store, PDFs, …) simply yield no extra context:
 * saving a memo must never depend on this.
 */
export async function readPageContext(tabId: number | undefined): Promise<PageContext> {
  if (tabId == null || typeof chrome === 'undefined' || !chrome.scripting?.executeScript) return {}
  try {
    const injection = chrome.scripting.executeScript({ target: { tabId }, func: collectPageContext, args: [MAX_SELECTED_TEXT_CHARS] })
    const timeout = new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), PAGE_CONTEXT_TIMEOUT_MS) })
    const results = await Promise.race([injection, timeout])
    const result = results?.[0]?.result
    if (!result) return {}
    return typeof result.selectedText === 'string' && result.selectedText ? { selectedText: result.selectedText } : {}
  } catch {
    return {}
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
