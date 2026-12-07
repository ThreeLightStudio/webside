import { useEffect, useState } from 'react'
import { getImage } from '../store/imageStore'
import type { MemoCapture } from './types'
import './picker.css'

/** An object URL for a stored image while the component shows it; `missing` once it is known not to be there. */
export function useStoredImage(imageId: string | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; url?: string; blob?: Blob }>({ id: '' })
  useEffect(() => {
    if (!imageId) return
    let url: string | undefined
    let active = true
    getImage(imageId).then((image) => {
      if (!active) return
      url = image ? URL.createObjectURL(image.blob) : undefined
      setLoaded({ id: imageId, ...(url && image ? { url, blob: image.blob } : {}) })
    }, () => { if (active) setLoaded({ id: imageId }) })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [imageId])
  const current = loaded.id === imageId ? loaded : undefined
  return { url: current?.url, blob: current?.blob, missing: current !== undefined && !current.url }
}

export type CaptureQuoteProps = {
  capture: MemoCapture
  openLabel: string
  missingLabel: string
  onOpen: () => void
}

/** The picked image as a quote in the page's memo list; pressing it opens the viewer tab. */
export function CaptureQuote({ capture, openLabel, missingLabel, onOpen }: CaptureQuoteProps) {
  const { url, missing } = useStoredImage(capture.imageId)
  const ratio = capture.image.width > 0 ? `${capture.image.width} / ${capture.image.height}` : undefined
  return (
    <figure className="ws-capture-quote">
      {missing ? (
        <span className="ws-capture-quote__missing">{missingLabel}</span>
      ) : (
        <button type="button" className="ws-capture-quote__open" title={openLabel} aria-label={`${capture.title} · ${openLabel}`} onClick={onOpen}>
          {url ? <img className="ws-capture-quote__image" src={url} alt="" /> : <span className="ws-capture-quote__placeholder" style={ratio ? { aspectRatio: ratio } : undefined} />}
        </button>
      )}
      <figcaption className="ws-capture-quote__title">{capture.title}</figcaption>
    </figure>
  )
}

/** A small, non-interactive picture with the title, for rows that are themselves a button. */
export function CaptureThumb({ capture, missingLabel }: { capture: MemoCapture; missingLabel: string }) {
  const { url, missing } = useStoredImage(capture.imageId)
  return (
    <span className="ws-capture-thumb">
      {url ? <img className="ws-capture-thumb__image" src={url} alt="" /> : <span className="ws-capture-thumb__image" aria-hidden="true" />}
      <span className="ws-capture-thumb__title">{missing ? `${capture.title} · ${missingLabel}` : capture.title}</span>
    </span>
  )
}
