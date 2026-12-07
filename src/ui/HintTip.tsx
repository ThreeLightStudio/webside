import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

export type HintTipProps = {
  children: ReactNode
  /** A second paragraph, set apart from the first. */
  more?: string
  /** A text button under the text. Pressing it closes the bubble. */
  action?: { label: string; onSelect: () => void }
  /** Esc, a key typed, or a press outside the hint row. */
  onDismiss: () => void
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock'])

/**
 * A bubble above the right end of the composer's hint row, pointing at the
 * button there. It opens by itself to say why something did not happen, and
 * leaves on the next key or a press elsewhere, so it never covers what is
 * being written. A press inside the hint row keeps it, so the button it
 * points at can still be pressed.
 */
export function HintTip({ children, more, action, onDismiss }: HintTipProps) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const row = rootRef.current?.closest('.ws-composer__hint') ?? rootRef.current
      if (!row?.contains(event.target as Node)) dismissRef.current()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (!MODIFIER_KEYS.has(event.key)) dismissRef.current()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <span ref={rootRef} role="status" className="ws-term__tip ws-hint-tip">
      <span>{children}</span>
      {more ? <span className="ws-hint-tip__more">{more}</span> : null}
      {action ? (
        <button type="button" className="ws-term__action" onClick={() => { dismissRef.current(); action.onSelect() }}>{action.label}</button>
      ) : null}
    </span>
  )
}
