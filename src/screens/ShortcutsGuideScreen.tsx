import { ArrowLeft, Check, ExternalLink } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { getExtensionCommands, openChromeShortcutsPage } from '../chromeApi'
import { currentPlatform } from '../settingsModel'
import {
  EXTENSION_DISPLAY_NAME,
  formatKeysText,
  guideActionLabel,
  isChromeShortcutsUrl,
  resolveShortcutStatuses
} from '../shortcutsModel'
import { copyTextToClipboard } from '../thoughtExport'
import { IconButton } from '../ui'
import './settings/settings.css'
import type { ScreenProps } from './types'

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="ws-settings__keys">
      {keys.map((key, idx) => <kbd key={`${key}-${idx}`} className="ws-settings__key">{key}</kbd>)}
    </span>
  )
}

const POLL_INTERVAL_MS = 1500

/**
 * Step-by-step side panel guide shown alongside `chrome://extensions/shortcuts`.
 * Helps the user locate Webside quickly and confirms live when shortcuts are bound.
 */
export function ShortcutsGuideScreen({ activeTab, i18n, navigate }: ScreenProps) {
  const { t, locale } = i18n
  const platform = currentPlatform()
  const [commands, setCommands] = useState<chrome.commands.Command[] | undefined>(undefined)
  const [copiedName, setCopiedName] = useState(false)
  const [hadMissing, setHadMissing] = useState(false)
  const mountedHadMissingRef = useRef(false)

  useEffect(() => {
    let alive = true
    const refresh = () => {
      void getExtensionCommands().then((list) => {
        if (!alive) return
        setCommands(list)
        if (list) {
          const next = resolveShortcutStatuses(list, platform)
          if (next.missingCount > 0 && !mountedHadMissingRef.current) {
            mountedHadMissingRef.current = true
            setHadMissing(true)
          }
        }
      })
    }
    refresh()
    const timer = setInterval(refresh, POLL_INTERVAL_MS)
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [platform])

  const summary = resolveShortcutStatuses(commands, platform)
  const onShortcutsTab = isChromeShortcutsUrl(activeTab?.url)
  const findText = formatKeysText(summary.findKeys, summary.apple)
  const pasteText = formatKeysText(summary.pasteKeys, summary.apple)
  const allReadyCelebration = hadMissing && commands !== undefined && summary.missingCount === 0
  const firstMissing = summary.firstMissing

  const copyName = () => {
    void copyTextToClipboard(EXTENSION_DISPLAY_NAME, locale).then(() => setCopiedName(true)).catch(() => {})
  }

  return (
    <div className="ws-screen">
      <header className="ws-header">
        <div className="ws-header__row">
          <IconButton
            className="ws-settings__back"
            label={t('settings.guideBackSettings')}
            icon={<ArrowLeft size={18} aria-hidden="true" />}
            onClick={() => navigate('settings')}
          />
          <h1 className="ws-header__title ws-settings__header-title">{t('settings.guideTitle')}</h1>
        </div>
      </header>

      <div className="ws-simple ws-settings ws-guide">
        {allReadyCelebration ? (
          <section className="ws-card ws-guide__done" role="status">
            <div className="ws-guide__done-badge" aria-hidden="true">
              <Check size={20} strokeWidth={2.5} />
            </div>
            <div className="ws-guide__hero">
              <h2 className="ws-guide__hero-title">{t('settings.guideDoneTitle')}</h2>
              <p className="ws-guide__hero-sub">{t('settings.guideDoneSub')}</p>
            </div>
            <div className="ws-guide__done-list">
              {summary.items.map((item) => (
                <div key={item.name} className="ws-settings__shortcut">
                  <span>{t(item.labelKey)}</span>
                  <Keys keys={item.boundKeys} />
                </div>
              ))}
            </div>
            <button type="button" className="ws-settings__cta-primary" onClick={() => navigate('capture')}>
              {t('settings.guideDoneBack')}
            </button>
          </section>
        ) : (
          <>
            <div className="ws-guide__hero">
              <h2 className="ws-guide__hero-title">{t('settings.guideHeroTitle')}</h2>
              <p className="ws-guide__hero-sub">{t('settings.guideHeroSub')}</p>
            </div>

            <section className="ws-card ws-guide__steps">
              <div className="ws-guide__step">
                <span className={`ws-guide__num${copiedName ? ' ws-guide__num--done' : ' ws-guide__num--active'}`}>
                  {copiedName ? <Check size={13} strokeWidth={2.5} aria-hidden="true" /> : '1'}
                </span>
                <div className="ws-guide__step-body">
                  <p className="ws-guide__step-title">{t(copiedName ? 'settings.guideStep1Done' : 'settings.guideStep1Title')}</p>
                  <div className="ws-guide__copy-row">
                    <span className="ws-guide__copy-name">{EXTENSION_DISPLAY_NAME}</span>
                    <button type="button" className="ws-guide__copy-btn" onClick={copyName}>
                      {copiedName ? t('picker.viewerCopiedShort') : t('settings.guideCopyName')}
                    </button>
                  </div>
                </div>
              </div>

              <div className={`ws-guide__step${copiedName ? ' ws-guide__step--focus' : ''}`}>
                <span className={`ws-guide__num${copiedName ? ' ws-guide__num--active' : ''}`}>2</span>
                <div className="ws-guide__step-body">
                  <p className="ws-guide__step-title">
                    {copiedName
                      ? t('settings.guideStep2TitleActive', { findKeys: findText })
                      : t('settings.guideStep2Title')}
                  </p>
                  <p className="ws-guide__step-desc">
                    {copiedName
                      ? t('settings.guideStep2DescActive', { pasteKeys: pasteText })
                      : t('settings.guideStep2Desc', { findKeys: findText })}
                  </p>
                </div>
              </div>

              <div className="ws-guide__step">
                <span className="ws-guide__num">3</span>
                <div className="ws-guide__step-body">
                  <p className="ws-guide__step-title">
                    {firstMissing
                      ? t('settings.guideStep3TitleMissing', { action: guideActionLabel(t(firstMissing.labelKey), firstMissing.chromeLabel) })
                      : t('settings.guideStep3Title')}
                  </p>
                  <p className="ws-guide__step-desc">
                    {firstMissing
                      ? t('settings.guideStep3DescMissing', { keys: firstMissing.defaultText })
                      : t('settings.guideStep3DescAllSet')}
                  </p>
                  <p className="ws-guide__activate-note">{t('settings.guideActivateNote')}</p>
                </div>
              </div>
            </section>

            <section className="ws-card ws-guide__live">
              <div className="ws-guide__live-head">
                <strong>{t('settings.guideLiveTitle')}</strong>
                <span>{t('settings.guideLiveSub')}</span>
              </div>
              {summary.items.map((item) => {
                const localized = t(item.labelKey)
                const showChromeName = localized.trim().toLowerCase() !== item.chromeLabel.trim().toLowerCase()
                return (
                  <div key={item.name} className="ws-settings__shortcut">
                    <div className="ws-settings__shortcut-label">
                      <span>{localized}</span>
                      {showChromeName ? <span className="ws-settings__shortcut-sub">{item.chromeLabel}</span> : null}
                      {item.missing ? (
                        <span className="ws-settings__shortcut-sub">{t('settings.shortcutUnsetShort', { keys: item.defaultText })}</span>
                      ) : null}
                    </div>
                    {item.missing ? (
                      <span className="ws-settings__unset-chip">{t('settings.shortcutUnset')}</span>
                    ) : (
                      <Keys keys={item.boundKeys} />
                    )}
                  </div>
                )
              })}
            </section>

            {!onShortcutsTab ? (
              <button type="button" className="ws-settings__cta-secondary" onClick={() => { void openChromeShortcutsPage() }}>
                <span>{t('settings.guideReopenTab')}</span>
                <ExternalLink size={14} aria-hidden="true" />
              </button>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}
