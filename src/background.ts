import { badgeTextForUrl } from './pageNotes'
import { TOGGLE_SIDE_PANEL_MESSAGE } from './sidePanelToggle'
import { chromeKv } from './store/kv'
import { listMemos, subscribeMemos } from './store/memoStore'
import { ensureMigrated } from './store/migrate'

const TOGGLE_PANEL_COMMAND = 'toggle-side-panel'
const BADGE_BACKGROUND = '#1B1B1A'
const BADGE_TEXT = '#FFFFFF'

const kv = chromeKv()

// ── Side panel ──────────────────────────────────────────────────────────────

function configurePanelBehavior() {
  // The extension handles the icon click itself (chrome.action.onClicked): only
  // a click it handles grants activeTab, which lets the panel read the selected
  // text of the tab it was opened on. openPanelOnActionClick would open the
  // panel without that grant.
  chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: false }).catch(() => {})
}

// Set this on every worker start so an updated or reloaded extension keeps it.
configurePanelBehavior()

function togglePanel(tab: chrome.tabs.Tab | undefined) {
  if (!chrome.sidePanel || tab?.windowId == null) return
  const windowId = tab.windowId
  // sidePanel.open() only works inside the user gesture (shortcut or icon
  // click), so it must not wait on anything. It is a no-op when the panel is
  // already open; in that case the open panel receives the message below and
  // closes itself. A panel this call just created is not listening yet and
  // stays open.
  chrome.sidePanel.open({ windowId }).catch(() => {})
  chrome.runtime.sendMessage({ type: TOGGLE_SIDE_PANEL_MESSAGE, windowId }).catch(() => {})
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === TOGGLE_PANEL_COMMAND) togglePanel(tab)
})
chrome.action.onClicked.addListener((tab) => togglePanel(tab))

// ── Data ────────────────────────────────────────────────────────────────────

/** Moves data from the old storage layout once; safe to call before every read. */
function migrated() {
  return ensureMigrated(kv).catch(() => undefined)
}

chrome.runtime.onInstalled.addListener(() => {
  configurePanelBehavior()
  void migrated().then(refreshVisibleTabBadges)
})
chrome.runtime.onStartup.addListener(() => { void migrated().then(refreshVisibleTabBadges) })

// ── Toolbar badge: how many memos are attached to the page in view ──────────

function setBadge(tabId: number, text: string) {
  // The tab may have closed in the meantime; that is not an error worth surfacing.
  chrome.action.setBadgeText({ tabId, text }).catch(() => {})
}

async function refreshBadges(tabs: Array<chrome.tabs.Tab | undefined>) {
  const targets = tabs.filter((tab): tab is chrome.tabs.Tab => tab?.id != null)
  if (targets.length === 0) return
  let memos
  try {
    await migrated()
    memos = await listMemos(kv)
  } catch {
    return
  }
  for (const tab of targets) setBadge(tab.id as number, badgeTextForUrl(memos, tab.url))
}

/** After memos change, every visible tab's count may be stale. */
async function refreshVisibleTabBadges() {
  const tabs = await chrome.tabs.query({ active: true }).catch(() => [])
  await refreshBadges(tabs)
}

chrome.action.setBadgeBackgroundColor({ color: BADGE_BACKGROUND }).catch(() => {})
chrome.action.setBadgeTextColor?.({ color: BADGE_TEXT }).catch(() => {})

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void chrome.tabs.get(tabId).then((tab) => refreshBadges([tab])).catch(() => {})
})
chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  // Chrome clears a tab's badge when it navigates, so set it again once the
  // new address is known and once more when the page finished loading.
  if (changeInfo.url === undefined && changeInfo.status !== 'complete') return
  void refreshBadges([tab])
})
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) void refreshVisibleTabBadges()
})
subscribeMemos(kv, () => { void refreshVisibleTabBadges() })
void refreshVisibleTabBadges()
