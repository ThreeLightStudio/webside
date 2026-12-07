import { shortcutLabels } from '../../settingsModel'
import type { ScreenProps } from '../types'

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="ws-settings__keys">
      {keys.map((key) => <kbd key={key} className="ws-settings__key">{key}</kbd>)}
    </span>
  )
}

export function ShortcutsCard({ i18n, platform }: { i18n: ScreenProps['i18n']; platform: string | undefined }) {
  const { t } = i18n
  const labels = shortcutLabels(platform)
  return (
    <section className="ws-card" aria-labelledby="ws-settings-shortcuts-title">
      <h2 className="ws-card__title" id="ws-settings-shortcuts-title">{t('settings.shortcutsTitle')}</h2>
      <div className="ws-settings__shortcut"><span>{t('settings.shortcutToggle')}</span><Keys keys={labels.toggle} /></div>
      <div className="ws-settings__shortcut"><span>{t('settings.shortcutPick')}</span><Keys keys={labels.pick} /></div>
      <div className="ws-settings__shortcut"><span>{t('settings.shortcutSave')}</span><Keys keys={labels.save} /></div>
      {labels.apple ? <p className="ws-settings__help">{t('settings.shortcutsNoteWindows')}</p> : null}
    </section>
  )
}
