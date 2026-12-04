import { Ellipsis, Play } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import type { MenuItem } from './Menu'

export type MemoRowProps = {
  /** Already formatted, e.g. "오후 2:14". */
  time: string
  note: string
  quote?: string
  /** "재생 시점 4:18"; shown under the note. */
  mediaLabel?: string
  /** Makes the media label a button (e.g. reopen the video at that time). */
  onMediaClick?: () => void
  mediaTitle?: string
  /** Just written: bold time, dark quote rule. */
  fresh?: boolean
  /** The row being edited: shaded background. */
  current?: boolean
  /** A quiet line under the note, e.g. "Saved on this device". */
  status?: ReactNode
  /** Items of the "more" menu. */
  menuItems: MenuItem[]
  moreLabel: string
  menuLabel: string
  showMoreLabel: string
  showLessLabel: string
}

/** One memo in the three-column layout: time, text, "more" menu. */
export function MemoRow({
  time, note, quote, mediaLabel, onMediaClick, mediaTitle, fresh, current, status, menuItems, moreLabel, menuLabel, showMoreLabel, showLessLabel
}: MemoRowProps) {
  const noteRef = useRef<HTMLParagraphElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)

  useLayoutEffect(() => {
    const element = noteRef.current
    if (!element || expanded) return
    // Four lines are shown; anything longer gets the "show more" button.
    setOverflowing(element.scrollHeight > element.clientHeight + 1)
  }, [note, expanded])

  return (
    <li className={`ws-memo${current ? ' ws-memo--current' : ''}`} aria-current={current ? 'true' : undefined}>
      <span className={`ws-memo__time${fresh ? ' ws-memo__time--fresh' : ''}`}>{fresh ? <strong>{time}</strong> : time}</span>
      <div className="ws-memo__body">
        {quote ? <blockquote className={`ws-memo__quote${fresh ? ' ws-memo__quote--fresh' : ''}`}>{quote}</blockquote> : null}
        <p ref={noteRef} className={`ws-memo__note${expanded ? '' : ' ws-memo__note--clamped'}`}>{note}</p>
        {overflowing || expanded ? (
          <button type="button" className="ws-button ws-button--text ws-memo__expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? showLessLabel : showMoreLabel}
          </button>
        ) : null}
        {mediaLabel ? (
          <span className="ws-memo__meta">
            {onMediaClick ? (
              <button type="button" className="ws-memo__media" title={mediaTitle} onClick={onMediaClick}>
                <Play size={11} aria-hidden="true" />{mediaLabel}
              </button>
            ) : (
              <span className="ws-memo__media"><Play size={11} aria-hidden="true" />{mediaLabel}</span>
            )}
          </span>
        ) : null}
        {status}
      </div>
      <Menu
        items={menuItems}
        label={menuLabel}
        trigger={(props) => <IconButton {...props} size="sm" label={moreLabel} icon={<Ellipsis size={16} aria-hidden="true" />} />}
      />
    </li>
  )
}
