import { Check, Copy, Crosshair, Image as ImageIcon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Locale, Translate } from '../i18n'
import { copyTextToClipboard } from '../thoughtExport'
import { Button, IconButton, Notice } from '../ui'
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
  /** The picker shortcut as assigned in Chrome; empty when none is set. */
  shortcut: string
  onCancel: () => void
  onClear: () => void
  onAllowAllSites: () => void
  onOpenLarge: () => void
}

/** Above the input: the picker in progress, or what was picked with its image. */
export function PickPreview({ state, page, pageKey, t, locale, shortcut, onCancel, onClear, onAllowAllSites, onOpenLarge }: PickPreviewProps) {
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

  if (state.status === 'blocked') {
    return <Notice tone="error" action={{ label: t('picker.cancel'), onClick: onClear }}>{t('picker.blocked')}</Notice>
  }

  if (state.status === 'needsCapture') {
    return (
      <div className="ws-pick" role="alert">
        <p className="ws-pick__message">{shortcut ? t('picker.needsCapture', { shortcut }) : t('picker.needsCaptureNoShortcut')}</p>
        <div className="ws-pick__actions">
          <Button variant="text" onClick={onAllowAllSites}>{t('picker.allowAllSites')}</Button>
          <Button variant="text" onClick={onClear}>{t('picker.dismiss')}</Button>
        </div>
      </div>
    )
  }

  if (state.pageKey !== pageKey) return null

  const { info, image, imageProblem, detail } = state

  const copyInfo = () => {
    copyTextToClipboard(formatCaptureForClipboard(info, page, t), locale).then(() => setCopied('info'), () => setCopied('error'))
  }
  const copyImage = () => {
    if (!image) return
    copyImageToClipboard(image.blob).then(() => setCopied('image'), () => setCopied('error'))
  }

  // Only what was picked. Where it sits shows in the viewer tab; selectors
  // and the rest go out with "Copy details", never on this card.
  return (
    <div className="ws-pick">
      {image ? (
        <button type="button" className="ws-pick__open" title={t('picker.openLarge')} aria-label={`${info.title} · ${t('picker.openLarge')}`} onClick={onOpenLarge}>
          <img className="ws-pick__image" src={image.url} alt="" />
        </button>
      ) : (
        <p className="ws-pick__problem">{t(imageProblem === 'offscreen' ? 'picker.offscreen' : 'picker.captureError')}{detail ? ` (${detail})` : ''}</p>
      )}
      <div className="ws-pick__head">
        <span className="ws-pick__title">{info.title}</span>
        <IconButton size="sm" label={t('picker.remove')} icon={<X size={15} aria-hidden="true" />} onClick={onClear} />
      </div>
      <div className="ws-pick__actions">
        <Button variant="text" icon={<Copy size={13} aria-hidden="true" />} onClick={copyInfo}>{t('picker.copyInfo')}</Button>
        <Button variant="text" icon={<ImageIcon size={13} aria-hidden="true" />} onClick={copyImage} disabled={!image}>{t('picker.copyImage')}</Button>
        {copied ? (
          <span className="ws-pick__copied" role="status">
            {copied === 'error' ? t('picker.copyError') : <><Check size={13} strokeWidth={2.5} aria-hidden="true" />{t('picker.copied')}</>}
          </span>
        ) : null}
      </div>
    </div>
  )
}
