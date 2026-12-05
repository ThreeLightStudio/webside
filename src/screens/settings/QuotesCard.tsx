import { useCallback, useEffect, useRef, useState } from 'react'
import { hasAllSitesAccess, hasPermissionsApi, removeAllSitesAccess, requestAllSitesAccess, subscribeAccessChanges } from '../../chromeApi'
import { Switch } from '../../ui'
import type { ScreenProps } from '../types'

/** Space left above the card when it is scrolled to: the list's own padding. */
const REVEAL_GAP_PX = 12

/** `reveal` scrolls the card into view once, for a visitor sent here to find it. */
export function QuotesCard({ i18n, reveal = false }: { i18n: ScreenProps['i18n']; reveal?: boolean }) {
  const { t } = i18n
  const rootRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const card = rootRef.current
    const list = card?.parentElement
    if (!reveal || !card || !list) return
    // Scroll the list itself: scrollIntoView would also move the screen and hide the header.
    list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top - REVEAL_GAP_PX
  }, [reveal])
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
    <section ref={rootRef} className="ws-card" aria-labelledby="ws-settings-quotes-title">
      <h2 className="ws-card__title" id="ws-settings-quotes-title">{t('settings.quotesTitle')}</h2>
      <div className="ws-settings__row">
        <span>{t('settings.quotesAllSites')}</span>
        <Switch checked={allSites} onChange={change} label={t('settings.quotesAllSites')} />
      </div>
      <p className="ws-settings__help">{t(allSites ? 'settings.quotesHelpOn' : 'settings.quotesHelpOff')}</p>
    </section>
  )
}
