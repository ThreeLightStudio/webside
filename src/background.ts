import { applyDevActionMark } from './devIcon'
import { nextNoticeOnInstalled } from './onboardingModel'
import { badgeTextForUrl } from './pageNotes'
import { PENDING_FULLPAGE_KEY, PENDING_PICKER_KEY, START_FULLPAGE_MESSAGE, START_PICKER_MESSAGE } from './picker/messages'
import { captureImageIds } from './picker/types'
import { TOGGLE_SIDE_PANEL_MESSAGE } from './sidePanelToggle'
import { deleteImages, listImageIds, orphanImageIds } from './store/imageStore'
import { chromeKv } from './store/kv'
import { listMemos, subscribeMemos } from './store/memoStore'
import { ensureMigrated } from './store/migrate'
import { loadGuideNotice, saveGuideNotice } from './store/settingsStore'

const TOGGLE_PANEL_COMMAND = 'toggle-side-panel'
const START_PICKER_COMMAND = 'start-area-picker'
const CAPTURE_FULL_PAGE_COMMAND = 'capture-full-page'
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
applyDevActionMark()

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

/**
 * The shortcut grants activeTab on the tab in view, so the picker can open
 * there even if the panel was opened on another tab. An open panel starts it
 * from the message; a panel this press had to open reads the session note.
 */
function startPicker(tab: chrome.tabs.Tab | undefined) {
  if (!chrome.sidePanel || tab?.windowId == null) return
  const windowId = tab.windowId
  chrome.sidePanel.open({ windowId }).catch(() => {})
  chrome.storage.session.set({ [PENDING_PICKER_KEY]: { windowId, at: Date.now() } }).catch(() => {})
  chrome.runtime.sendMessage({ type: START_PICKER_MESSAGE, windowId }).catch(() => {})
}

function startFullPage(tab: chrome.tabs.Tab | undefined) {
  if (!chrome.sidePanel || tab?.windowId == null) return
  const windowId = tab.windowId
  chrome.sidePanel.open({ windowId }).catch(() => {})
  chrome.storage.session.set({ [PENDING_FULLPAGE_KEY]: { windowId, at: Date.now() } }).catch(() => {})
  chrome.runtime.sendMessage({ type: START_FULLPAGE_MESSAGE, windowId }).catch(() => {})
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === TOGGLE_PANEL_COMMAND) togglePanel(tab)
  else if (command === START_PICKER_COMMAND) startPicker(tab)
  else if (command === CAPTURE_FULL_PAGE_COMMAND) startFullPage(tab)
})
chrome.action.onClicked.addListener((tab) => togglePanel(tab))

// ── Data ────────────────────────────────────────────────────────────────────

/** Moves data from the old storage layout once; safe to call before every read. */
function migrated() {
  return ensureMigrated(kv).catch(() => undefined)
}

/**
 * Drops images no memo points to. Only when the browser starts or the
 * extension is installed: a deleted memo keeps its image until then, so its
 * undo (a few seconds, in an open panel) never finds the image gone.
 */
async function collectOrphanImages() {
  try {
    const [memos, imageIds] = await Promise.all([listMemos(kv), listImageIds()])
    await deleteImages(orphanImageIds(imageIds, memos.flatMap((memo) => (memo.capture ? captureImageIds(memo.capture) : []))))
  } catch {
    // Left for the next start.
  }
}

async function handleInstalledNotice(reason: string) {
  try {
    const current = await loadGuideNotice(kv)
    const next = nextNoticeOnInstalled(current, reason)
    await saveGuideNotice(kv, next)
  } catch {
    // Non-critical: the banner falls back gracefully.
  }
  if (reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('guide.html'), active: true }).catch(() => {})
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  configurePanelBehavior()
  applyDevActionMark()
  void migrated().then(refreshVisibleTabBadges)
  void collectOrphanImages()
  void handleInstalledNotice(details.reason)
})
chrome.runtime.onStartup.addListener(() => {
  applyDevActionMark()
  void migrated().then(refreshVisibleTabBadges)
  void collectOrphanImages()
})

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
