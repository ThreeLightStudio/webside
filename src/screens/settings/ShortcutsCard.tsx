import { ExternalLink } from 'lucide-react'
import { openChromeShortcutsPage } from '../../chromeApi'
import { shortcutLabels } from '../../settingsModel'
import type { ShortcutSummary } from '../../shortcutsModel'
import type { ScreenProps } from '../types'

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="ws-settings__keys">
      {keys.map((key, idx) => <kbd key={`${key}-${idx}`} className="ws-settings__key">{key}</kbd>)}
    </span>
  )
}

export function ShortcutsCard({
  i18n,
  platform,
  surface,
  summary,
  onOpenGuide
}: {
  i18n: ScreenProps['i18n']
  platform: string | undefined
  surface: ScreenProps['surface']
  summary: ShortcutSummary
  onOpenGuide: () => void
}) {
  const { t } = i18n
  const labels = shortcutLabels(platform)
  const firstMissing = summary.firstMissing

  const handleOpenShortcuts = () => {
    void openChromeShortcutsPage()
    if (surface === 'sidepanel') onOpenGuide()
  }

  return (
    <section className="ws-card" aria-labelledby="ws-settings-shortcuts-title">
      <div className="ws-settings__card-head">
        <h2 className="ws-card__title" id="ws-settings-shortcuts-title">{t('settings.shortcutsTitle')}</h2>
        {summary.missingCount > 0 ? (
          <span className="ws-settings__warn-pill">{t('settings.shortcutsMissingBadge', { count: summary.missingCount })}</span>
        ) : null}
      </div>

      {summary.items.map((item) => (
        <div key={item.name} className={`ws-settings__shortcut${item.missing ? ' ws-settings__shortcut--missing' : ''}`}>
          <div className="ws-settings__shortcut-label">
            <span>{t(item.labelKey)}</span>
            {item.missing ? (
              <span className="ws-settings__shortcut-sub">{t('settings.shortcutConflictHint', { keys: item.defaultText })}</span>
            ) : null}
          </div>
          {item.missing ? (
            <span className="ws-settings__unset-chip">{t('settings.shortcutUnset')}</span>
          ) : (
            <Keys keys={item.boundKeys} />
          )}
        </div>
      ))}

      <div className="ws-settings__shortcut">
        <span>{t('settings.shortcutSave')}</span>
        <Keys keys={labels.save} />
      </div>

      {firstMissing ? (
        <p className="ws-settings__help">{t('settings.shortcutsHelpMissing', { keys: firstMissing.defaultText })}</p>
      ) : labels.apple ? (
        <p className="ws-settings__help">{t('settings.shortcutsNoteWindows')}</p>
      ) : null}

      <button
        type="button"
        className={summary.missingCount > 0 ? 'ws-settings__cta-primary' : 'ws-settings__cta-secondary'}
        onClick={handleOpenShortcuts}
      >
        <span>{t(summary.missingCount > 0 ? 'settings.shortcutsOpenFix' : 'settings.shortcutsOpenChange')}</span>
        <ExternalLink size={14} aria-hidden="true" />
      </button>
    </section>
  )
}
