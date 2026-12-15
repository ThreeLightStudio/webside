import { Check, Copy, Crosshair, Image as ImageIcon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Locale, Translate } from '../i18n'
import { copyTextToClipboard } from '../thoughtExport'
import { Button, IconButton } from '../ui'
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
  onOpenLarge: () => void
}

/** Above the input: the picker in progress, or what was picked with its image. */
export function PickPreview({ state, page, pageKey, t, locale, onCancel, onClear, onOpenLarge }: PickPreviewProps) {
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

  // Without access to this tab the composer's hint row says so and offers the way in.
  if (state.status === 'blocked' || state.status === 'needsCapture') return null

  if (state.pageKey !== pageKey) return null

  const { info, image, imageProblem, detail } = state
  const pasted = info.kind === 'pasted'
  const displayTitle = pasted && image && image.width > 0 && image.height > 0 ? `${info.title} · ${image.width}×${image.height}` : info.title

  const copyInfo = () => {
    copyTextToClipboard(formatCaptureForClipboard(info, page, t), locale).then(() => setCopied('info'), () => setCopied('error'))
  }
  const copyImage = () => {
    if (!image) return
    copyImageToClipboard(image.blob).then(() => setCopied('image'), () => setCopied('error'))
  }

  // Only what was picked or pasted. Where a pick sits shows in the viewer tab;
  // selectors and the rest go out with "Copy details", never on this card.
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
        <span className="ws-pick__title">{displayTitle}</span>
        <IconButton size="sm" label={t(pasted ? 'picker.pastedRemove' : 'picker.remove')} icon={<X size={15} aria-hidden="true" />} onClick={onClear} />
      </div>
      <div className="ws-pick__actions">
        {!pasted ? <Button variant="text" icon={<Copy size={13} aria-hidden="true" />} onClick={copyInfo}>{t('picker.copyInfo')}</Button> : null}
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
