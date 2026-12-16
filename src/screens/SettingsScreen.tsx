import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getExtensionCommands, openGuidePage } from '../chromeApi'
import { normalizeLocalePreference } from '../i18n'
import { GUIDE_NOTICE_KEY, hasUnreadGuideNotice, markGuideRead } from '../onboardingModel'
import type { GuideNoticeState } from '../onboardingModel'
import { currentPlatform } from '../settingsModel'
import { resolveShortcutStatuses } from '../shortcutsModel'
import { loadGuideNotice, saveGuideNotice, saveLocale } from '../store/settingsStore'
import { IconButton, Notice } from '../ui'
import { BackupCard } from './settings/BackupCard'
import { QuotesCard } from './settings/QuotesCard'
import { ShortcutsCard } from './settings/ShortcutsCard'
import './settings/settings.css'
import type { ScreenProps } from './types'

export function SettingsScreen({ kv, surface, memos, refreshMemos, localePreference, i18n, navigate, focus }: ScreenProps) {
  const { t } = i18n
  const platform = currentPlatform()
  const [languageFailed, setLanguageFailed] = useState(false)
  const [commands, setCommands] = useState<chrome.commands.Command[] | undefined>(undefined)
  const [guideNotice, setGuideNotice] = useState<GuideNoticeState | undefined>(undefined)

  useEffect(() => {
    let alive = true
    const refresh = () => {
      void getExtensionCommands().then((list) => { if (alive) setCommands(list) })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      window.removeEventListener('focus', refresh)
    }
  }, [])

  useEffect(() => {
    let alive = true
    void loadGuideNotice(kv).then((state) => { if (alive) setGuideNotice(state) }).catch(() => {})
    const stop = kv.subscribe((changes) => {
      if (GUIDE_NOTICE_KEY in changes) void loadGuideNotice(kv).then((state) => { if (alive) setGuideNotice(state) }).catch(() => {})
    })
    return () => {
      alive = false
      stop()
    }
  }, [kv])

  const shortcutSummary = resolveShortcutStatuses(commands, platform)
  const promoteShortcuts = shortcutSummary.missingCount > 0
  const unreadGuide = guideNotice !== undefined && hasUnreadGuideNotice(guideNotice)

  const handleOpenGuide = () => {
    const tab = unreadGuide && guideNotice?.kind !== 'install' ? 'whats-new' : 'start'
    const next = markGuideRead(guideNotice)
    setGuideNotice(next)
    void saveGuideNotice(kv, next).catch(() => {})
    void openGuidePage(tab)
  }

  const changeLanguage = async (value: string) => {
    setLanguageFailed(false)
    try {
      // The shell hears about the change through storage and switches the language.
      await saveLocale(kv, normalizeLocalePreference(value))
    } catch {
      setLanguageFailed(true)
    }
  }

  const shortcutsCard = (
    <ShortcutsCard
      i18n={i18n}
      platform={platform}
      surface={surface}
      summary={shortcutSummary}
      onOpenGuide={() => navigate('shortcutsGuide')}
    />
  )

  return (
    <div className="ws-screen">
      <header className="ws-header">
        <div className="ws-header__row">
          {surface === 'sidepanel' ? (
            <IconButton className="ws-settings__back" label={t('settings.backLabel')} icon={<ArrowLeft size={18} aria-hidden="true" />} onClick={() => navigate('capture')} />
          ) : null}
          <h1 className="ws-header__title ws-settings__header-title">{t('settings.title')}</h1>
        </div>
      </header>
      <div className="ws-simple ws-settings">
        <section className="ws-card ws-settings__guide-card" aria-labelledby="ws-settings-guide-title">
          <div className="ws-settings__guide-copy">
            <div className="ws-settings__guide-head">
              <h2 className="ws-card__title" id="ws-settings-guide-title">{t('guide.settingsTitle')}</h2>
              {unreadGuide ? <span className="ws-settings__guide-badge">{t('guide.settingsNewBadge')}</span> : null}
            </div>
            <p className="ws-settings__help">{t('guide.settingsDesc')}</p>
          </div>
          <button type="button" className="ws-settings__guide-btn" onClick={handleOpenGuide}>
            <span>{t('guide.settingsOpen')}</span>
            <ExternalLink size={13} aria-hidden="true" />
          </button>
        </section>
        {promoteShortcuts ? shortcutsCard : null}
        <BackupCard kv={kv} memos={memos} refreshMemos={refreshMemos} i18n={i18n} />
        <QuotesCard i18n={i18n} reveal={focus === 'quotes'} />
        <section className="ws-card" aria-labelledby="ws-settings-language-title">
          <h2 className="ws-card__title" id="ws-settings-language-title">{t('settings.languageTitle')}</h2>
          <label>
            <span className="ws-sr-only">{t('settings.languageLabel')}</span>
            <select className="ws-settings__select" value={localePreference} onChange={(event) => { void changeLanguage(event.target.value) }}>
              <option value="auto">{t('settings.languageAuto')}</option>
              <option value="ko">{t('settings.languageKorean')}</option>
              <option value="en">{t('settings.languageEnglish')}</option>
            </select>
          </label>
          {languageFailed ? <Notice tone="error">{t('settings.languageSaveError')}</Notice> : null}
        </section>
        {!promoteShortcuts ? shortcutsCard : null}
      </div>
    </div>
  )
}
