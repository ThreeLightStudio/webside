import { Ellipsis } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { IconButton } from './IconButton'
import { Menu } from './Menu'
import { useClampOverflow } from './useClampOverflow'
import type { MenuItem } from './Menu'

export type MemoRowProps = {
  /** Already formatted, e.g. "오후 2:14". */
  time: string
  note: string
  quote?: string
  /** A picked image shown as a quote, above the quoted text. */
  media?: ReactNode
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
  /** Pressing the row goes to where the memo was written; without it the row is plain text. */
  onJump?: () => void
  jumpLabel?: string
}

/** One memo in the three-column layout: time, text, "more" menu. */
export function MemoRow({
  time, note, quote, media, fresh, current, status, menuItems, moreLabel, menuLabel, showMoreLabel, showLessLabel, onJump, jumpLabel
}: MemoRowProps) {
  const noteRef = useRef<HTMLParagraphElement>(null)
  const quoteRef = useRef<HTMLQuoteElement>(null)
  const [expanded, setExpanded] = useState(false)
  // The quote shows three lines and the note four; one button opens both.
  const overflowing = useClampOverflow([quoteRef, noteRef], !expanded, `${quote ?? ''}\u0000${note}`)

  return (
    <li className={`ws-memo${current ? ' ws-memo--current' : ''}`} aria-current={current ? 'true' : undefined}>
      {/* Laid over the time and the text, so the row keeps its layout and the buttons inside it stay their own. */}
      {onJump && !current ? <button type="button" className="ws-memo__jump" title={jumpLabel} aria-label={`${time} · ${jumpLabel ?? ''}`} onClick={onJump} /> : null}
      <span className={`ws-memo__time${fresh ? ' ws-memo__time--fresh' : ''}`}>{fresh ? <strong>{time}</strong> : time}</span>
      <div className="ws-memo__body">
        {media}
        {quote ? <blockquote ref={quoteRef} className={`ws-memo__quote${fresh ? ' ws-memo__quote--fresh' : ''}${expanded ? '' : ' ws-memo__quote--clamped'}`}>{quote}</blockquote> : null}
        {note ? <p ref={noteRef} className={`ws-memo__note${expanded ? '' : ' ws-memo__note--clamped'}`}>{note}</p> : null}
        {overflowing || expanded ? (
          <button type="button" className="ws-button ws-button--text ws-memo__expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? showLessLabel : showMoreLabel}
          </button>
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
