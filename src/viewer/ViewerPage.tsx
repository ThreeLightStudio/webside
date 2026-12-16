import { ArrowLeft, Check, Copy, Download, ExternalLink, Image as ImageIcon, Layers, Maximize2, Minimize2, Rows2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { openPage, returnToTab } from '../chromeApi'
import { createI18n, resolveLocale } from '../i18n'
import type { Locale } from '../i18n'
import { spotOf } from '../memoSpot'
import { downloadCaptureBlobs } from '../picker/fullPage'
import { formatBytes } from '../picker/fullPageMath'
import { PREVIEW_PICK_KEY } from '../picker/messages'
import { copyImageToClipboard, formatCaptureForClipboard } from '../picker/picker'
import type { CaptureInfo } from '../picker/picker'
import { captureImageEntries } from '../picker/types'
import type { CaptureImageEntry, CaptureImageMeta, MemoCapture } from '../picker/types'
import type { PreviewPick } from '../picker/usePicker'
import { getImage, PREVIEW_IMAGE_ID, previewImageId } from '../store/imageStore'
import { chromeKv } from '../store/kv'
import { getMemo, updateMemoCapture } from '../store/memoStore'
import { loadLocale } from '../store/settingsStore'
import { urlAtQuote } from '../textFragment'
import { copyTextToClipboard } from '../thoughtExport'
import type { PageMemo } from '../types'
import { Button } from '../ui'

type Loaded =
  | { state: 'loading' }
  | { state: 'missing' }
  | {
      state: 'ready'
      info: CaptureInfo
      entries: CaptureImageEntry[]
      page: { title?: string; url: string }
      sourceTabId?: number
      memo?: PageMemo
      initialPage: number
    }

type LoadedMedia = {
  id: string
  meta: CaptureImageMeta
  url?: string
  blob?: Blob
  missing: boolean
}

type ViewMode = 'continuous' | 'pages'

const COPIED_VISIBLE_MS = 2500

async function load(search: string): Promise<{ locale: Locale; loaded: Loaded }> {
  const kv = chromeKv()
  const locale = resolveLocale(await loadLocale(kv).catch(() => 'auto' as const))
  const params = new URLSearchParams(search)
  const rawPage = Number(params.get('page') ?? '1')
  const initialPage = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1
  const memoId = params.get('memo')
  if (memoId) {
    const memo = await getMemo(kv, memoId)
    if (!memo?.capture) return { locale, loaded: { state: 'missing' } }
    return {
      locale,
      loaded: {
        state: 'ready',
        info: memo.capture,
        entries: captureImageEntries(memo.capture),
        page: { ...(memo.title ? { title: memo.title } : {}), url: memo.url },
        memo,
        initialPage
      }
    }
  }
  if (params.get('preview') === '1') {
    const stored = await chrome.storage.session.get(PREVIEW_PICK_KEY)
    const preview = stored[PREVIEW_PICK_KEY] as PreviewPick | undefined
    if (!preview) return { locale, loaded: { state: 'missing' } }
    const entries: CaptureImageEntry[] = preview.images?.length
      ? preview.images.map((meta, index) => ({ imageId: previewImageId(index), image: meta }))
      : [{ imageId: PREVIEW_IMAGE_ID, image: { type: 'image/webp', width: 0, height: 0, bytes: 0 } }]
    return {
      locale,
      loaded: {
        state: 'ready',
        info: preview.info,
        entries,
        page: preview.page,
        ...(preview.sourceTabId != null ? { sourceTabId: preview.sourceTabId } : {}),
        initialPage
      }
    }
  }
  return { locale, loaded: { state: 'missing' } }
}

function useStoredImages(entries: CaptureImageEntry[]): LoadedMedia[] {
  const [media, setMedia] = useState<LoadedMedia[]>([])
  const key = entries.map((entry) => entry.imageId).join('|')

  useEffect(() => {
    if (entries.length === 0) { setMedia([]); return }
    let active = true
    const urls: string[] = []
    void Promise.all(
      entries.map(async (entry): Promise<LoadedMedia> => {
        try {
          const stored = await getImage(entry.imageId)
          if (!stored) return { id: entry.imageId, meta: entry.image, missing: true }
          const url = URL.createObjectURL(stored.blob)
          urls.push(url)
          return {
            id: entry.imageId,
            meta: {
              type: entry.image.type || stored.blob.type,
              width: entry.image.width,
              height: entry.image.height,
              bytes: entry.image.bytes || stored.blob.size
            },
            url,
            blob: stored.blob,
            missing: false
          }
        } catch {
          return { id: entry.imageId, meta: entry.image, missing: true }
        }
      })
    ).then((items) => {
      if (!active) {
        for (const url of urls) URL.revokeObjectURL(url)
        return
      }
      setMedia(items)
    })

    return () => {
      active = false
      for (const url of urls) URL.revokeObjectURL(url)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return media
}

/**
 * A picked or full-page capture at full size in a tab of its own, with its note.
 * Supports single-image picks and multi-page A4 captures (continuous & by-page modes).
 */
export function ViewerPage({ search }: { search: string }) {
  const [locale, setLocale] = useState<Locale>(resolveLocale('auto'))
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' })
  const { t, formatDate } = useMemo(() => createI18n(locale), [locale])
  const [actualSize, setActualSize] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>('continuous')
  const [activePage, setActivePage] = useState(1)
  const [copied, setCopied] = useState<'info' | 'image' | 'error' | number | undefined>(undefined)
  const [natural, setNatural] = useState<{ width: number; height: number } | undefined>(undefined)
  const sliceRefs = useRef<Map<number, HTMLElement>>(new Map())
  const didInitialScroll = useRef(false)

  const entries = loaded.state === 'ready' ? loaded.entries : []
  const media = useStoredImages(entries)

  useEffect(() => {
    didInitialScroll.current = false
    void load(search).then((result) => {
      setLocale(result.locale)
      setLoaded(result.loaded)
      if (result.loaded.state === 'ready') setActivePage(result.loaded.initialPage)
    }, () => setLoaded({ state: 'missing' }))
  }, [search])

  useEffect(() => {
    if (!copied && copied !== 0) return
    const timer = setTimeout(() => setCopied(undefined), COPIED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [copied])

  const title = loaded.state === 'ready' ? loaded.info.title : undefined
  useEffect(() => {
    document.documentElement.lang = locale
    if (title) document.title = t('picker.viewerTitle', { title })
  }, [locale, t, title])

  // Jump to `?page=<n>` once images mount.
  useEffect(() => {
    if (loaded.state !== 'ready' || media.length === 0 || didInitialScroll.current) return
    didInitialScroll.current = true
    if (loaded.initialPage > 1) {
      const target = sliceRefs.current.get(loaded.initialPage - 1)
      target?.scrollIntoView({ behavior: 'auto', block: 'start' })
    }
  }, [loaded, media.length])

  if (loaded.state === 'loading') return <main className="ws-viewer" aria-busy="true" />
  if (loaded.state === 'missing' || (media.length > 0 && media.every((item) => item.missing))) {
    return <main className="ws-viewer"><p className="ws-viewer__missing">{t('picker.viewerNotFound')}</p></main>
  }

  const { info, page, sourceTabId, memo } = loaded
  const isMulti = entries.length >= 2
  const firstMedia = media[0]
  const totalBytes = media.reduce((sum, item) => sum + (item.blob?.size ?? item.meta.bytes), 0)
  const displayWidth = firstMedia?.meta.width || natural?.width || 0
  const spot = memo ? spotOf(memo) : undefined
  const pageTargetUrl = memo ? urlAtQuote(page.url, memo.selectedText, memo.position) : page.url

  const openOriginal = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!spot || pageTargetUrl !== page.url) return
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    void openPage(pageTargetUrl, spot)
  }

  const backToWritingTab = async () => {
    const focused = await returnToTab(sourceTabId)
    if (!focused) void openPage(page.url)
  }

  const copyInfo = () => {
    copyTextToClipboard(formatCaptureForClipboard(info, page, t), locale).then(() => setCopied('info'), () => setCopied('error'))
  }

  const copySingleImage = (blob: Blob | undefined, tag: 'image' | number) => {
    if (!blob) return
    copyImageToClipboard(blob).then(() => setCopied(tag), () => setCopied('error'))
  }

  const downloadAll = () => {
    const blobs = media.map((item) => item.blob).filter((blob): blob is Blob => blob !== undefined)
    void downloadCaptureBlobs(blobs, page.title || info.title)
  }

  const downloadOne = (blob: Blob | undefined, index: number) => {
    if (!blob) return
    void downloadCaptureBlobs([blob], page.title || info.title, isMulti ? index : undefined)
  }

  const jumpToPage = (index: number) => {
    setActivePage(index + 1)
    const target = sliceRefs.current.get(index)
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const removePageFromMemo = async (index: number) => {
    if (!memo?.capture || entries.length <= 1) return
    const nextEntries = entries.filter((_, i) => i !== index)
    const [first, ...rest] = nextEntries
    const nextCapture: MemoCapture = {
      ...memo.capture,
      imageId: first.imageId,
      image: first.image,
      ...(rest.length > 0 ? { extraImages: rest } : { extraImages: undefined })
    }
    if (rest.length === 0) delete nextCapture.extraImages
    const updated = await updateMemoCapture(chromeKv(), memo.id, nextCapture, new Date())
    if (!updated?.capture) return
    setLoaded({
      ...loaded,
      info: updated.capture,
      entries: captureImageEntries(updated.capture),
      memo: updated
    })
    setActivePage((current) => Math.min(current, nextEntries.length))
  }

  const actualWidth = natural ? natural.width / window.devicePixelRatio : undefined
  const showCopyInfo = info.kind !== 'pasted' && info.kind !== 'fullpage'
  const kickerBase = memo
    ? t('picker.viewerSaved', { time: formatDate(new Date(memo.createdAt), { dateStyle: 'medium', timeStyle: 'short' }) })
    : t('picker.viewerPreview')
  const kicker = isMulti ? `${kickerBase} · ${t('picker.fullPageMeta', { count: entries.length })}` : kickerBase

  return (
    <main className="ws-viewer">
      <header className="ws-viewer__head">
        <div className="ws-viewer__heading">
          <p className="ws-viewer__kicker">{kicker}</p>
          <h1 className="ws-viewer__title">{isMulti ? (page.title || info.title) : info.title}</h1>
          <a className="ws-viewer__page" href={pageTargetUrl} target="_blank" rel="noopener noreferrer" title={t('picker.viewerOpenPage')} onClick={openOriginal}>
            {page.title || page.url}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
        <div className="ws-viewer__actions">
          {!memo ? (
            <Button variant="primary" size="sm" icon={<ArrowLeft size={14} aria-hidden="true" />} onClick={() => { void backToWritingTab() }}>
              {t('picker.viewerBackToTab')}
            </Button>
          ) : null}
          {isMulti ? (
            <div className="ws-viewer__seg" role="tablist" aria-label={t('picker.fullPageTitle')}>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'continuous'}
                className={`ws-viewer__seg-btn${viewMode === 'continuous' ? ' ws-viewer__seg-btn--active' : ''}`}
                onClick={() => setViewMode('continuous')}
              >
                <Rows2 size={13} aria-hidden="true" />
                {t('picker.viewerContinuous')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'pages'}
                className={`ws-viewer__seg-btn${viewMode === 'pages' ? ' ws-viewer__seg-btn--active' : ''}`}
                onClick={() => setViewMode('pages')}
              >
                <Layers size={13} aria-hidden="true" />
                {t('picker.viewerByPage')}
              </button>
            </div>
          ) : null}
          <Button variant="secondary" size="sm" icon={actualSize ? <Minimize2 size={14} aria-hidden="true" /> : <Maximize2 size={14} aria-hidden="true" />} onClick={() => setActualSize(!actualSize)}>
            {t(actualSize ? 'picker.viewerFit' : 'picker.viewerActual')}
          </Button>
          {showCopyInfo ? <Button variant="secondary" size="sm" icon={<Copy size={14} aria-hidden="true" />} onClick={copyInfo}>{t('picker.copyInfo')}</Button> : null}
          {!isMulti ? (
            <Button variant="secondary" size="sm" icon={<ImageIcon size={14} aria-hidden="true" />} onClick={() => copySingleImage(firstMedia?.blob, 'image')} disabled={!firstMedia?.blob}>
              {t('picker.copyImage')}
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" icon={<Download size={14} aria-hidden="true" />} onClick={downloadAll} disabled={media.every((item) => !item.blob)}>
            {t(isMulti ? 'picker.downloadZip' : 'picker.downloadOne')}
          </Button>
          {copied === 'info' || copied === 'image' || copied === 'error' ? (
            <span className="ws-viewer__copied" role="status">
              {copied === 'error' ? t('picker.copyError') : <><Check size={14} strokeWidth={2.5} aria-hidden="true" />{t('picker.copied')}</>}
            </span>
          ) : null}
        </div>
      </header>

      <div className="ws-viewer__body">
        {isMulti ? (
          <div className={`ws-viewer__stage ws-viewer__stage--multi${viewMode === 'pages' ? ' ws-viewer__stage--pages' : ''}${actualSize ? ' ws-viewer__stage--actual' : ''}`}>
            {viewMode === 'continuous' ? (
              <div className="ws-viewer__continuous">
                {media.map((item, index) => (
                  <div
                    key={item.id}
                    className="ws-viewer__slice"
                    ref={(node) => { if (node) sliceRefs.current.set(index, node); else sliceRefs.current.delete(index) }}
                  >
                    <span className="ws-viewer__slice-tag">{index + 1} / {media.length}</span>
                    {item.url ? (
                      <img
                        className="ws-viewer__slice-img"
                        src={item.url}
                        alt={t('picker.viewerPageItem', { page: index + 1 })}
                        style={actualSize && item.meta.width > 0 ? { width: `${item.meta.width / window.devicePixelRatio}px` } : undefined}
                        onClick={() => setActualSize(!actualSize)}
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="ws-viewer__cards">
                {media.map((item, index) => (
                  <article
                    key={item.id}
                    className="ws-viewer__card"
                    ref={(node) => { if (node) sliceRefs.current.set(index, node); else sliceRefs.current.delete(index) }}
                  >
                    <div className="ws-viewer__card-bar">
                      <div className="ws-viewer__card-meta">
                        <strong>{t('picker.viewerPageHeader', { page: index + 1, total: media.length })}</strong>
                        <span>
                          {item.meta.width > 0 ? `${item.meta.width.toLocaleString()}×${item.meta.height.toLocaleString()} · ` : ''}
                          WebP {formatBytes(item.blob?.size ?? item.meta.bytes)}
                        </span>
                      </div>
                      <div className="ws-viewer__card-actions">
                        <button
                          type="button"
                          className={`ws-viewer__pill${copied === index ? ' ws-viewer__pill--done' : ''}`}
                          onClick={() => copySingleImage(item.blob, index)}
                          disabled={!item.blob}
                        >
                          {copied === index ? (
                            <><Check size={13} strokeWidth={2.5} aria-hidden="true" />{t('picker.viewerCopiedShort')}</>
                          ) : (
                            <><ImageIcon size={13} aria-hidden="true" />{t('picker.copyImage')}</>
                          )}
                        </button>
                        <button type="button" className="ws-viewer__pill" onClick={() => downloadOne(item.blob, index)} disabled={!item.blob}>
                          <Download size={13} aria-hidden="true" />
                          {t('picker.downloadOne')}
                        </button>
                        {memo ? (
                          <button
                            type="button"
                            className="ws-viewer__pill ws-viewer__pill--icon"
                            aria-label={t('picker.fullPageRemoveOne', { page: index + 1 })}
                            title={t('picker.fullPageRemoveOne', { page: index + 1 })}
                            onClick={() => { void removePageFromMemo(index) }}
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {item.url ? (
                      <img
                        className="ws-viewer__card-img"
                        src={item.url}
                        alt={t('picker.viewerPageItem', { page: index + 1 })}
                        style={actualSize && item.meta.width > 0 ? { width: `${item.meta.width / window.devicePixelRatio}px` } : undefined}
                      />
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className={`ws-viewer__stage${actualSize ? ' ws-viewer__stage--actual' : ''}`}>
            {firstMedia?.url ? (
              <img
                className="ws-viewer__image"
                src={firstMedia.url}
                alt={info.title}
                style={actualSize && actualWidth ? { width: `${actualWidth}px` } : undefined}
                onLoad={(event) => setNatural({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
                onClick={() => setActualSize(!actualSize)}
              />
            ) : null}
          </div>
        )}

        <aside className="ws-viewer__side">
          {isMulti ? (
            <>
              <section>
                <div className="ws-viewer__label-row">
                  <h2 className="ws-viewer__label">{t('picker.viewerPagesLabel', { count: media.length })}</h2>
                  <span className="ws-viewer__label-sub">{t(viewMode === 'pages' ? 'picker.viewerPagesCopy' : 'picker.viewerPagesJump')}</span>
                </div>
                <div className="ws-viewer__page-list">
                  {media.map((item, index) => (
                    <div
                      key={item.id}
                      className={`ws-viewer__page-item${activePage === index + 1 ? ' ws-viewer__page-item--active' : ''}`}
                    >
                      <button type="button" className="ws-viewer__page-jump" onClick={() => jumpToPage(index)}>
                        {item.url ? <img className="ws-viewer__page-thumb" src={item.url} alt="" /> : <span className="ws-viewer__page-thumb" aria-hidden="true" />}
                        <span className="ws-viewer__page-info">
                          <strong>{t('picker.viewerPageItem', { page: index + 1 })}</strong>
                          <span>
                            {item.meta.width > 0 ? `${item.meta.width.toLocaleString()}×${item.meta.height.toLocaleString()} · ` : ''}
                            {formatBytes(item.blob?.size ?? item.meta.bytes)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={`ws-viewer__mini-copy${copied === index ? ' ws-viewer__mini-copy--done' : ''}`}
                        onClick={() => copySingleImage(item.blob, index)}
                        disabled={!item.blob}
                      >
                        {copied === index ? t('picker.viewerCopiedShort') : t('picker.viewerCopyShort')}
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <p className="ws-viewer__ai-tip">{t('picker.viewerAiTip')}</p>
            </>
          ) : null}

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
          {isMulti ? (
            <section>
              <h2 className="ws-viewer__label">{t('picker.viewerFileInfo')}</h2>
              <div className="ws-viewer__spec">
                {t('picker.viewerFileSummary', { count: media.length, size: formatBytes(totalBytes) })}
                {displayWidth > 0 ? <><br />{t('picker.viewerWidthSummary', { width: displayWidth.toLocaleString() })}</> : null}
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </main>
  )
}
