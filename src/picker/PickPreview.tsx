import { Check, Copy, Crosshair, Download, ExternalLink, Image as ImageIcon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Locale, Translate } from '../i18n'
import { copyTextToClipboard } from '../thoughtExport'
import { Button, IconButton } from '../ui'
import { formatBytes } from './fullPageMath'
import { copyImageToClipboard, formatCaptureForClipboard } from './picker'
import type { PickerState } from './usePicker'
import './picker.css'

const COPIED_VISIBLE_MS = 2500

export type PickPreviewProps = {
  state: PickerState
  page: { title?: string; url: string }
  /** The page in view; a finished pick shows only on the page it was taken on. */
  pageKey: string | undefined
  t: Translate
  locale: Locale
  onCancel: () => void
  onClear: () => void
  onRemoveImage: (index: number) => void
  onUndoRemoveImage: () => void
  onDownloadAll: () => void
  onOpenLarge: (pageNumber?: number) => void
}

/** Above the input: picking/capturing progress, or attached single/multi-image preview. */
export function PickPreview({
  state,
  page,
  pageKey,
  t,
  locale,
  onCancel,
  onClear,
  onRemoveImage,
  onUndoRemoveImage,
  onDownloadAll,
  onOpenLarge
}: PickPreviewProps) {
  const [copied, setCopied] = useState<'info' | 'image' | 'error' | undefined>(undefined)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(undefined), COPIED_VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [copied])

  if (state.status === 'idle') return null

  if (state.status === 'picking') {
    return (
      <div className="ws-pick ws-pick--status" role="status">
        <Crosshair size={14} aria-hidden="true" />
        <span className="ws-pick__status-text">{t('picker.picking')}</span>
        <Button variant="text" onClick={onCancel}>{t('picker.cancel')}</Button>
      </div>
    )
  }

  if (state.status === 'capturingFullPage') {
    const percent = state.total > 0 ? Math.min(100, Math.round((state.captured / state.total) * 100)) : 0
    return (
      <div className="ws-pick ws-pick--progress" role="status" aria-live="polite">
        <div className="ws-pick__progress-top">
          <div className="ws-pick__progress-copy">
            <strong>{t('picker.fullPageCapturing')}</strong>
            <span>{t('picker.fullPageProgress', { captured: Math.max(1, state.captured), total: Math.max(1, state.total) })}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onCancel}>{t('picker.cancel')}</Button>
        </div>
        <div className="ws-pick__progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div className="ws-pick__progress-fill" style={{ width: `${Math.max(8, percent)}%` }} />
        </div>
      </div>
    )
  }

  // Without access to this tab the composer's hint row says so and offers the way in.
  if (state.status === 'blocked' || state.status === 'needsCapture') return null

  if (state.pageKey !== pageKey) return null

  const { info, image, images, undoRemoved, imageProblem, detail } = state
  const isMulti = images.length >= 2
  const pasted = info.kind === 'pasted'
  const fullPage = info.kind === 'fullpage'
  const totalBytes = images.reduce((sum, item) => sum + item.blob.size, 0)

  if (isMulti) {
    return (
      <div className="ws-pick ws-pick--multi">
        <div className="ws-pick__head">
          <span className="ws-pick__title ws-pick__title--strong">
            {t('picker.fullPageMeta', { count: images.length })}
            <span className="ws-pick__sub"> · {t('picker.fullPageMetaDetail', { size: formatBytes(totalBytes) })}</span>
          </span>
          <Button variant="text" onClick={onClear}>{t('picker.fullPageClearAll')}</Button>
        </div>

        {undoRemoved ? (
          <div className="ws-strip__undo" role="status">
            <span>{t('picker.fullPageRemoved', { page: undoRemoved.index + 1 })}</span>
            <button type="button" className="ws-strip__undo-btn" onClick={onUndoRemoveImage}>{t('capture.undo')}</button>
          </div>
        ) : null}

        <div className="ws-strip" role="list" aria-label={t('picker.fullPageMeta', { count: images.length })}>
          {images.map((item, index) => (
            <div className="ws-strip__card" role="listitem" key={item.url}>
              <button
                type="button"
                className="ws-strip__open"
                title={t('picker.openLarge')}
                aria-label={`${t('picker.viewerPageItem', { page: index + 1 })} · ${t('picker.openLarge')}`}
                onClick={() => onOpenLarge(index + 1)}
              >
                <img className="ws-strip__image" src={item.url} alt="" />
              </button>
              <button
                type="button"
                className="ws-strip__remove"
                aria-label={t('picker.fullPageRemoveOne', { page: index + 1 })}
                title={t('picker.fullPageRemoveOne', { page: index + 1 })}
                onClick={() => onRemoveImage(index)}
              >
                <X size={11} strokeWidth={2.5} aria-hidden="true" />
              </button>
              <span className="ws-strip__num">{index + 1}</span>
            </div>
          ))}
        </div>

        <div className="ws-pick__actions">
          <Button variant="text" icon={<ExternalLink size={13} aria-hidden="true" />} onClick={() => onOpenLarge(1)}>
            {t('picker.openLarge')}
          </Button>
          <Button variant="text" icon={<Download size={13} aria-hidden="true" />} onClick={onDownloadAll}>
            {t('picker.downloadAll')}
          </Button>
          <span className="ws-pick__hint-right">{t('picker.fullPageRemoveHint')}</span>
        </div>
      </div>
    )
  }

  const displayTitle = (pasted || fullPage) && image && image.width > 0 && image.height > 0
    ? `${info.title} · ${image.width}×${image.height}`
    : info.title

  const copyInfo = () => {
    copyTextToClipboard(formatCaptureForClipboard(info, page, t), locale).then(() => setCopied('info'), () => setCopied('error'))
  }
  const copyImage = () => {
    if (!image) return
    copyImageToClipboard(image.blob).then(() => setCopied('image'), () => setCopied('error'))
  }

  return (
    <div className="ws-pick">
      {undoRemoved ? (
        <div className="ws-strip__undo" role="status">
          <span>{t('picker.fullPageRemoved', { page: undoRemoved.index + 1 })}</span>
          <button type="button" className="ws-strip__undo-btn" onClick={onUndoRemoveImage}>{t('capture.undo')}</button>
        </div>
      ) : null}
      {image ? (
        <button type="button" className="ws-pick__open" title={t('picker.openLarge')} aria-label={`${info.title} · ${t('picker.openLarge')}`} onClick={() => onOpenLarge(1)}>
          <img className="ws-pick__image" src={image.url} alt="" />
        </button>
      ) : (
        <p className="ws-pick__problem">{t(imageProblem === 'offscreen' ? 'picker.offscreen' : 'picker.captureError')}{detail ? ` (${detail})` : ''}</p>
      )}
      <div className="ws-pick__head">
        <span className="ws-pick__title">{displayTitle}</span>
        <IconButton size="sm" label={t(pasted || fullPage ? 'picker.pastedRemove' : 'picker.remove')} icon={<X size={15} aria-hidden="true" />} onClick={onClear} />
      </div>
      <div className="ws-pick__actions">
        {!pasted && !fullPage ? <Button variant="text" icon={<Copy size={13} aria-hidden="true" />} onClick={copyInfo}>{t('picker.copyInfo')}</Button> : null}
        <Button variant="text" icon={<ImageIcon size={13} aria-hidden="true" />} onClick={copyImage} disabled={!image}>{t('picker.copyImage')}</Button>
        {fullPage && image ? <Button variant="text" icon={<Download size={13} aria-hidden="true" />} onClick={onDownloadAll}>{t('picker.downloadOne')}</Button> : null}
        {copied ? (
          <span className="ws-pick__copied" role="status">
            {copied === 'error' ? t('picker.copyError') : <><Check size={13} strokeWidth={2.5} aria-hidden="true" />{t('picker.copied')}</>}
          </span>
        ) : null}
      </div>
    </div>
  )
}
