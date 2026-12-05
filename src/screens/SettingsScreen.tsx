import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { normalizeLocalePreference } from '../i18n'
import { currentPlatform } from '../settingsModel'
import { saveLocale } from '../store/settingsStore'
import { IconButton, Notice } from '../ui'
import { BackupCard } from './settings/BackupCard'
import { QuotesCard } from './settings/QuotesCard'
import { ShortcutsCard } from './settings/ShortcutsCard'
import './settings/settings.css'
import type { ScreenProps } from './types'

export function SettingsScreen({ kv, surface, memos, refreshMemos, localePreference, i18n, navigate, focus }: ScreenProps) {
  const { t } = i18n
  const [languageFailed, setLanguageFailed] = useState(false)

  const changeLanguage = async (value: string) => {
    setLanguageFailed(false)
    try {
      // The shell hears about the change through storage and switches the language.
      await saveLocale(kv, normalizeLocalePreference(value))
    } catch {
      setLanguageFailed(true)
    }
  }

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
        <ShortcutsCard i18n={i18n} platform={currentPlatform()} />
      </div>
    </div>
  )
}
