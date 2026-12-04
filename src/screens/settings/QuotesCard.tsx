import { useCallback, useEffect, useState } from 'react'
import { hasAllSitesAccess, hasPermissionsApi, removeAllSitesAccess, requestAllSitesAccess, subscribeAccessChanges } from '../../chromeApi'
import { Switch } from '../../ui'
import type { ScreenProps } from '../types'

export function QuotesCard({ i18n }: { i18n: ScreenProps['i18n'] }) {
  const { t } = i18n
  const [allSites, setAllSites] = useState(false)

  const sync = useCallback(() => { void hasAllSitesAccess().then(setAllSites) }, [])
  useEffect(() => {
    sync()
    return subscribeAccessChanges(sync)
  }, [sync])

  const change = (next: boolean) => {
    // Outside the extension (the dev server) there is nothing to ask: only the look changes.
    if (!hasPermissionsApi()) {
      setAllSites(next)
      return
    }
    // Called straight from the click: the permission prompt needs the user gesture.
    const done = next ? requestAllSitesAccess() : removeAllSitesAccess()
    void done.then(sync)
  }

  return (
    <section className="ws-card" aria-labelledby="ws-settings-quotes-title">
      <h2 className="ws-card__title" id="ws-settings-quotes-title">{t('settings.quotesTitle')}</h2>
      <div className="ws-settings__row">
        <span>{t('settings.quotesAllSites')}</span>
        <Switch checked={allSites} onChange={change} label={t('settings.quotesAllSites')} />
      </div>
      <p className="ws-settings__help">{t(allSites ? 'settings.quotesHelpOn' : 'settings.quotesHelpOff')}</p>
    </section>
  )
}
