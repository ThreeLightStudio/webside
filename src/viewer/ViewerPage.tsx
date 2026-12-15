import { Check, Copy, ExternalLink, Image as ImageIcon, Maximize2, Minimize2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'
import { openPage } from '../chromeApi'
import { createI18n, resolveLocale } from '../i18n'
import type { Locale } from '../i18n'
import { spotOf } from '../memoSpot'
import { useStoredImage } from '../picker/CaptureImage'
import { PREVIEW_PICK_KEY } from '../picker/messages'
import { copyImageToClipboard, formatCaptureForClipboard } from '../picker/picker'
import type { CaptureInfo } from '../picker/picker'
import type { PreviewPick } from '../picker/usePicker'
import { PREVIEW_IMAGE_ID } from '../store/imageStore'
import { chromeKv } from '../store/kv'
import { getMemo } from '../store/memoStore'
import { loadLocale } from '../store/settingsStore'
import { urlAtQuote } from '../textFragment'
import { copyTextToClipboard } from '../thoughtExport'
import type { PageMemo } from '../types'
import { Button } from '../ui'

type Loaded =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'ready'; info: CaptureInfo; imageId: string; page: { title?: string; url: string }; memo?: PageMemo }

const COPIED_VISIBLE_MS = 2500

async function load(search: string): Promise<{ locale: Locale; loaded: Loaded }> {
  const kv = chromeKv()
  const locale = resolveLocale(await loadLocale(kv).catch(() => 'auto' as const))
  const params = new URLSearchParams(search)
  const memoId = params.get('memo')
  if (memoId) {
    const memo = await getMemo(kv, memoId)
    if (!memo?.capture) return { locale, loaded: { state: 'missing' } }
    return { locale, loaded: { state: 'ready', info: memo.capture, imageId: memo.capture.imageId, page: { ...(memo.title ? { title: memo.title } : {}), url: memo.url }, memo } }
  }
  if (params.get('preview') === '1') {
    const stored = await chrome.storage.session.get(PREVIEW_PICK_KEY)
    const preview = stored[PREVIEW_PICK_KEY] as PreviewPick | undefined
    if (!preview) return { locale, loaded: { state: 'missing' } }
    return { locale, loaded: { state: 'ready', info: preview.info, imageId: PREVIEW_IMAGE_ID, page: preview.page } }
  }
  return { locale, loaded: { state: 'missing' } }
}

/**
 * A picked image at full size in a tab of its own, with what was written
 * about it. Opened from a saved memo (`?memo=<id>`) or from the unsaved pick
 * in the panel (`?preview=1`).
 */
export function ViewerPage({ search }: { search: string }) {
  const [locale, setLocale] = useState<Locale>(resolveLocale('auto'))
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const { t, formatDate } = useMemo(() => createI18n(locale), [locale])
  const [actualSize, setActualSize] = useState(false)
  const [copied, setCopied] = useState<'info' | 'image' | 'error' | undefined>(undefined)
  const image = useStoredImage(loaded.state === 'ready' ? loaded.imageId : undefined)
  const [natural, setNatural] = useState<{ width: number; height: number } | undefined>(undefined)

  useEffect(() => {
    void load(search).then((result) => {
      setLocale(result.locale)
      setLoaded(result.loaded)
    }, () => setLoaded({ state: 'missing' }))
  }, [search])

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(undefined), COPIED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const title = loaded.state === 'ready' ? loaded.info.title : undefined
  useEffect(() => {
    document.documentElement.lang = locale
    if (title) document.title = t('picker.viewerTitle', { title })
  }, [locale, t, title])

  if (loaded.state === 'loading') return <main className="ws-viewer" aria-busy="true" />
  if (loaded.state === 'missing' || image.missing) {
    return <main className="ws-viewer"><p className="ws-viewer__missing">{t('picker.viewerNotFound')}</p></main>
  }

  const { info, page, memo } = loaded
  const spot = memo ? spotOf(memo) : undefined
  const pageTargetUrl = memo ? urlAtQuote(page.url, memo.selectedText, memo.position) : page.url
  const openOriginal = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!spot || pageTargetUrl !== page.url) return
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void openPage(pageTargetUrl, spot)
  }
  const copyInfo = () => {
    copyTextToClipboard(formatCaptureForClipboard(info, page, t), locale).then(() => setCopied('info'), () => setCopied('error'))
  }
  const copyImage = () => {
    if (!image.blob) return
    copyImageToClipboard(image.blob).then(() => setCopied('image'), () => setCopied('error'))
  }
  // Captures are in device pixels: at "actual size" one of them is one screen pixel again.
  const actualWidth = natural ? natural.width / window.devicePixelRatio : undefined

  return (
    <main className="ws-viewer">
      <header className="ws-viewer__head">
        <div className="ws-viewer__heading">
          <p className="ws-viewer__kicker">
            {memo ? t('picker.viewerSaved', { time: formatDate(new Date(memo.createdAt), { dateStyle: 'medium', timeStyle: 'short' }) }) : t('picker.viewerPreview')}
          </p>
          <h1 className="ws-viewer__title">{info.title}</h1>
          <a className="ws-viewer__page" href={pageTargetUrl} target="_blank" rel="noopener noreferrer" title={t('picker.viewerOpenPage')} onClick={openOriginal}>
            {page.title || page.url}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
        <div className="ws-viewer__actions">
          <Button variant="secondary" size="sm" icon={actualSize ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />} onClick={() => setActualSize(!actualSize)}>
            {t(actualSize ? 'picker.viewerFit' : 'picker.viewerActual')}
          </Button>
          {info.kind !== 'pasted' ? <Button variant="secondary" size="sm" icon={<Copy size={14} aria-hidden="true" />} onClick={copyInfo}>{t('picker.copyInfo')}</Button> : null}
          <Button variant="secondary" size="sm" icon={<ImageIcon size={14} aria-hidden="true" />} onClick={copyImage} disabled={!image.blob}>{t('picker.copyImage')}</Button>
          {copied ? (
            <span className="ws-viewer__copied" role="status">
              {copied === 'error' ? t('picker.copyError') : <><Check size={14} strokeWidth={2.5} aria-hidden="true" />{t('picker.copied')}</>}
            </span>
          ) : null}
        </div>
      </header>
      <div className="ws-viewer__body">
        <div className={`ws-viewer__stage${actualSize ? ' ws-viewer__stage--actual' : ''}`}>
          {image.url ? (
            <img
              className="ws-viewer__image"
              src={image.url}
              alt={info.title}
              style={actualSize && actualWidth ? { width: `${actualWidth}px` } : undefined}
              onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
              onClick={() => setActualSize(!actualSize)}
            />
          ) : null}
        </div>
        <aside className="ws-viewer__side">
          {info.headings.length ? (
            <section>
              <h2 className="ws-viewer__label">{t('picker.within')}</h2>
              <p className="ws-viewer__text">{info.headings.join(' › ')}</p>
            </section>
          ) : null}
          {memo?.selectedText ? (
            <section>
              <h2 className="ws-viewer__label">{t('picker.viewerQuote')}</h2>
              <blockquote className="ws-viewer__quote">{memo.selectedText}</blockquote>
            </section>
          ) : null}
          {memo?.note ? (
            <section>
              <h2 className="ws-viewer__label">{t('picker.viewerNote')}</h2>
              <p className="ws-viewer__note">{memo.note}</p>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  )
}
