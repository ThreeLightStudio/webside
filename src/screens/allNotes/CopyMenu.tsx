import { ChevronDown, Copy } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { toDateInputValue } from '../../allNotesModel'
import type { PresetRange } from '../../allNotesModel'

export type CopyMenuLabels = {
  button: string
  menu: string
  today: string
  week: string
  month: string
  all: string
  /** "4개" for a count. */
  count: (count: number) => string
  custom: string
  start: string
  end: string
  submit: string
}

export type CopyMenuProps = {
  counts: Record<PresetRange, number>
  labels: CopyMenuLabels
  /** Resolves to an error message to show in the menu, or nothing when the copy went through (the menu then closes). */
  onCopy: (range: PresetRange | 'custom', start: string, end: string) => Promise<string | undefined>
}

const PRESETS: Array<{ range: PresetRange; label: keyof Pick<CopyMenuLabels, 'today' | 'week' | 'month' | 'all'> }> = [
  { range: 'today', label: 'today' },
  { range: 'week', label: 'week' },
  { range: 'month', label: 'month' },
  { range: 'all', label: 'all' }
]

/** "복사" with its popover: today, this week, this month, all, or a custom period. */
export function CopyMenu({ counts, labels, onCopy }: CopyMenuProps) {
  const [open, setOpen] = useState(false)
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const popoverId = useId()

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false)
    setError(undefined)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  const toggle = () => {
    if (open) {
      close(false)
      return
    }
    const today = new Date()
    const weekAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 7)
    setStart(toDateInputValue(weekAgo))
    setEnd(toDateInputValue(today))
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    // Focus the first range that can be copied.
    const first = itemRefs.current.find((item) => item && !item.disabled)
    first?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false)
    }
    const dismiss = () => close(false)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('blur', dismiss)
    }
  }, [open, close])

  const run = async (range: PresetRange | 'custom') => {
    if (busy) return
    setBusy(true)
    try {
      const message = await onCopy(range, start, end)
      if (message) setError(message)
      else close(true)
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close(true)
    }
  }

  const onItemKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = itemRefs.current.filter((item): item is HTMLButtonElement => item !== null && !item.disabled)
    const at = enabled.indexOf(itemRefs.current[index]!)
    const move = (to: number) => {
      event.preventDefault()
      enabled[((to % enabled.length) + enabled.length) % enabled.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(enabled.length - 1)
  }

  return (
    <span className="ws-an__copy" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className="ws-button ws-button--text"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={toggle}
      >
        <Copy size={13} aria-hidden="true" />
        {labels.button}
        <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open ? (
        <div id={popoverId} className="ws-an__popover" role="group" aria-label={labels.menu}>
          <div role="menu" aria-label={labels.menu} className="ws-an__popover-list">
            {PRESETS.map(({ range, label }, index) => (
              <button
                key={range}
                ref={(element) => { itemRefs.current[index] = element }}
                type="button"
                role="menuitem"
                className="ws-an__popover-item"
                disabled={counts[range] === 0}
                onKeyDown={(event) => onItemKeyDown(event, index)}
                onClick={() => { void run(range) }}
              >
                {labels[label]}
                <span className="ws-an__popover-count">{labels.count(counts[range])}</span>
              </button>
            ))}
          </div>
          <div className="ws-an__custom">
            <span className="ws-an__custom-title">{labels.custom}</span>
            <div className="ws-an__custom-dates">
              <label>
                <span className="ws-sr-only">{labels.start}</span>
                <input type="date" className="ws-an__date" value={start} max={end || undefined} onChange={(event) => { setStart(event.target.value); setError(undefined) }} />
              </label>
              <label>
                <span className="ws-sr-only">{labels.end}</span>
                <input type="date" className="ws-an__date" value={end} min={start || undefined} onChange={(event) => { setEnd(event.target.value); setError(undefined) }} />
              </label>
            </div>
            {error ? <p role="alert" className="ws-an__custom-error">{error}</p> : null}
            <button type="button" className="ws-an__custom-submit" disabled={busy} onClick={() => { void run('custom') }}>{labels.submit}</button>
          </div>
        </div>
      ) : null}
    </span>
  )
}
