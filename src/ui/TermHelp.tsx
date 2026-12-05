import { useEffect, useId, useRef, useState } from 'react'

export type TermHelpProps = {
  /** The word in the sentence that explains itself. */
  term: string
  help: string
  /** A second paragraph, set apart from the explanation. */
  more?: string
  /** A text button under the explanation. Pressing it closes the bubble. */
  action?: { label: string; onSelect: () => void }
}

/**
 * A word that explains itself: the explanation shows while the pointer is on
 * it, and stays when it is pressed until Esc or a press elsewhere. The bubble
 * is positioned against the nearest positioned ancestor, so it can be wider
 * than the word. The pointer can move from the word into the bubble, so a
 * button inside it can be pressed.
 */
export function TermHelp({ term, help, more, action }: TermHelpProps) {
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const id = useId()
  const open = hovered || pinned

  useEffect(() => {
    if (!pinned) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setPinned(false)
    }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPinned(false) }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [pinned])

  return (
    <span ref={rootRef} className="ws-term" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <button
        type="button" className="ws-term__word" aria-expanded={open} aria-describedby={open ? id : undefined}
        onClick={() => setPinned((value) => !value)}
      >
        {term}
      </button>
      {open ? (
        <span id={id} role={action ? undefined : 'tooltip'} className="ws-term__tip">
          <span>{help}</span>
          {more ? <span>{more}</span> : null}
          {action ? (
            <button
              type="button" className="ws-term__action"
              onClick={() => { setPinned(false); setHovered(false); action.onSelect() }}
            >
              {action.label}
            </button>
          ) : null}
        </span>
      ) : null}
    </span>
  )
}
