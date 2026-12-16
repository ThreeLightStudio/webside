import { RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getActiveTab, subscribeToActiveTab } from './chromeApi'
import { createI18n, resolveLocale } from './i18n'
import type { LocalePreference } from './i18n'
import {
  OPEN_SHORTCUTS_GUIDE_MESSAGE,
  SHORTCUTS_GUIDE_PENDING_KEY,
  SIDEPANEL_OPEN_KEY,
  SIDEPANEL_PING_MESSAGE,
  SIDEPANEL_PONG_MESSAGE
} from './onboardingModel'
import { AllNotesScreen } from './screens/AllNotesScreen'
import { CaptureLoading, CaptureScreen } from './screens/CaptureScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ShortcutsGuideScreen } from './screens/ShortcutsGuideScreen'
import type { ScreenFocus, ScreenName } from './screens/types'
import { isChromeShortcutsUrl } from './shortcutsModel'
import { closeSidePanelOnToggle } from './sidePanelToggle'
import { chromeKv } from './store/kv'
import { listMemos, subscribeMemos } from './store/memoStore'
import { ensureMigrated } from './store/migrate'
import { LOCALE_KEY, loadLocale } from './store/settingsStore'
import type { ActiveTab, ChromeSurface, PageMemo } from './types'
import { Button, EmptyState } from './ui'

type LoadState = 'loading' | 'ready' | 'error'

/** Opens the data, follows the tab and the language, and shows one screen. */
export function App({ surface }: { surface: ChromeSurface }) {
  const kv = useMemo(() => chromeKv(), [])
  const [localePreference, setLocalePreference] = useState<LocalePreference>('auto')
  const locale = resolveLocale(localePreference)
  const i18n = useMemo(() => createI18n(locale), [locale])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [memos, setMemos] = useState<PageMemo[]>([])
  const [activeTab, setActiveTab] = useState<ActiveTab | null>(null)
  const [screen, setScreen] = useState<ScreenName>(surface === 'options' ? 'settings' : 'capture')
  const [focus, setFocus] = useState<ScreenFocus | undefined>(undefined)
  const navigate = useCallback((next: ScreenName, nextFocus?: ScreenFocus) => {
    setScreen(next)
    setFocus(nextFocus)
  }, [])

  const refreshMemos = useCallback(async () => {
    try {
      setMemos(await listMemos(kv))
    } catch {
      // Keep showing what is on screen; the next change event tries again.
    }
  }, [kv])

  const open = useCallback(async () => {
    setLoadState('loading')
    try {
      await ensureMigrated(kv)
      const [list, preference] = await Promise.all([listMemos(kv), loadLocale(kv)])
      setMemos(list)
      setLocalePreference(preference)
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }, [kv])

  useEffect(() => { void open() }, [open])

  useEffect(() => {
    const stopMemos = subscribeMemos(kv, () => { void refreshMemos() })
    const stopLocale = kv.subscribe((changes) => {
      if (LOCALE_KEY in changes) void loadLocale(kv).then(setLocalePreference).catch(() => {})
    })
    return () => {
      stopMemos()
      stopLocale()
    }
  }, [kv, refreshMemos])

  useEffect(() => {
    let active = true
    void getActiveTab().then((tab) => { if (active) setActiveTab(tab) }).catch(() => {})
    const stop = subscribeToActiveTab(setActiveTab)
    return () => {
      active = false
      stop()
    }
  }, [])

  useEffect(() => surface === 'sidepanel' ? closeSidePanelOnToggle() : undefined, [surface])

  // Announce side panel presence so `guide.html` Step 1 checks off automatically when opened,
  // and switch directly to the shortcuts guide when triggered from `guide.html`.
  useEffect(() => {
    if (surface !== 'sidepanel' || typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return
    const announce = () => {
      chrome.storage.session?.set({ [SIDEPANEL_OPEN_KEY]: Date.now() }).catch(() => {})
      chrome.runtime.sendMessage({ type: SIDEPANEL_PONG_MESSAGE }).catch(() => {})
    }
    announce()
    void chrome.storage.session?.get(SHORTCUTS_GUIDE_PENDING_KEY).then((stored) => {
      const at = stored?.[SHORTCUTS_GUIDE_PENDING_KEY]
      if (typeof at === 'number' && Date.now() - at < 5000) {
        setScreen('shortcutsGuide')
        chrome.storage.session?.remove(SHORTCUTS_GUIDE_PENDING_KEY).catch(() => {})
      }
    }).catch(() => {})
    const onMessage = (message: unknown) => {
      const req = message as { type?: unknown } | null
      if (req?.type === SIDEPANEL_PING_MESSAGE) announce()
      if (req?.type === OPEN_SHORTCUTS_GUIDE_MESSAGE) {
        setScreen('shortcutsGuide')
        chrome.storage.session?.remove(SHORTCUTS_GUIDE_PENDING_KEY).catch(() => {})
      }
    }
    chrome.runtime.onMessage.addListener(onMessage)
    return () => { chrome.runtime.onMessage.removeListener(onMessage) }
  }, [surface])

  // If the user visits Chrome's extension shortcuts tab while on Settings, show the step-by-step guide alongside it.
  const activeUrl = activeTab?.url
  useEffect(() => {
    if (surface === 'sidepanel' && screen === 'settings' && isChromeShortcutsUrl(activeUrl)) {
      setScreen('shortcutsGuide')
    }
  }, [surface, screen, activeUrl])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const { t } = i18n

  if (loadState === 'error') {
    return (
      <div className="ws-app">
        <EmptyState
          role="alert"
          title={t('app.storageErrorTitle')}
          action={<Button size="md" icon={<RotateCcw size={15} aria-hidden="true" />} onClick={() => { void open() }}>{t('app.retry')}</Button>}
        >
          {t('app.storageErrorDescription')}
        </EmptyState>
      </div>
    )
  }

  if (loadState === 'loading') {
    return <div className="ws-app"><CaptureLoading i18n={i18n} /></div>
  }

  const props = { kv, surface, memos, refreshMemos, activeTab, i18n, localePreference, navigate, focus }
  return (
    <div className="ws-app">
      {screen === 'capture'
        ? <CaptureScreen {...props} />
        : screen === 'allNotes'
          ? <AllNotesScreen {...props} />
          : screen === 'shortcutsGuide'
            ? <ShortcutsGuideScreen {...props} />
            : <SettingsScreen {...props} />}
    </div>
  )
}
