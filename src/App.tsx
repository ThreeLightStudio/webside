import { RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { getActiveTab, subscribeToActiveTab } from './chromeApi'
import { createI18n, resolveLocale } from './i18n'
import type { LocalePreference } from './i18n'
import { AllNotesScreen } from './screens/AllNotesScreen'
import { CaptureLoading, CaptureScreen } from './screens/CaptureScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import type { ScreenFocus, ScreenName } from './screens/types'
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
      {screen === 'capture' ? <CaptureScreen {...props} /> : screen === 'allNotes' ? <AllNotesScreen {...props} /> : <SettingsScreen {...props} />}
    </div>
  )
}
