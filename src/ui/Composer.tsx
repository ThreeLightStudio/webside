import { ArrowUp, Check, Lock, Maximize2, Minimize2, Pencil, X } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type { ClipboardEvent, KeyboardEvent, ReactNode, Ref } from 'react'
import { Button } from './Button'
import { IconButton } from './IconButton'

export type ComposerProps = {
  value: string
  onChange: (value: string) => void
  /** Cmd/Ctrl+Enter, or the send button. Only called when `canSubmit`. */
  onSubmit: () => void
  /** Esc. When omitted, Esc does nothing here. */
  onCancel?: () => void
  /** Accessible name of the textarea ("메모"). */
  label: string
  placeholder: string
  disabled?: boolean
  canSubmit: boolean
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Icon of the submit button: arrow for a new note, check when saving an edit. */
  submitIcon?: 'send' | 'check' | 'lock'
  submitLabel: string
  /** Text of the submit button in the expanded layout ("남기기"). */
  submitLongLabel: string
  expandLabel: string
  collapseLabel: string
  hint: ReactNode
  /** Hint of the expanded layout; defaults to `hint`. */
  hintLong?: ReactNode
  /** Rendered above the box: quote, error, editing bar. */
  top?: ReactNode
  /** Called when the textarea gains focus. */
  onFocus?: () => void
  /** Called on paste inside the textarea (e.g. to attach a clipboard image). */
  onPaste?: (event: ClipboardEvent<HTMLTextAreaElement>) => void
  inputRef?: Ref<HTMLTextAreaElement>
}

function isSubmitShortcut(event: KeyboardEvent<HTMLTextAreaElement>) {
  return event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing
}

/**
 * The input at the bottom of the panel. `expanded` turns it into a full-height
 * editor; the textarea stays at the same place in the tree, so focus is kept.
 */
export function Composer({
  value, onChange, onSubmit, onCancel, label, placeholder, disabled, canSubmit, expanded, onExpandedChange, submitIcon = 'send',
  submitLabel, submitLongLabel, expandLabel, collapseLabel, hint, hintLong, top, onFocus, onPaste, inputRef
}: ComposerProps) {
  const localRef = useRef<HTMLTextAreaElement | null>(null)
  const setRef = (element: HTMLTextAreaElement | null) => {
    localRef.current = element
    if (typeof inputRef === 'function') inputRef(element)
    else if (inputRef) (inputRef as { current: HTMLTextAreaElement | null }).current = element
  }

  // Grow with the text up to the CSS max-height; keep empty inputs at their CSS single-line height
  // and re-measure when the side panel width changes so an initial narrow frame never locks height.
  useLayoutEffect(() => {
    const element = localRef.current
    if (!element) return
    const syncHeight = () => {
      if (expanded || !value) {
        element.style.height = ''
        return
      }
      element.style.height = 'auto'
      element.style.height = `${element.scrollHeight}px`
    }
    syncHeight()
    if (expanded || !value || typeof ResizeObserver === 'undefined') return
    let lastWidth = element.clientWidth
    const observer = new ResizeObserver(() => {
      const nextWidth = element.clientWidth
      if (nextWidth === lastWidth) return
      lastWidth = nextWidth
      syncHeight()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [value, expanded])

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSubmitShortcut(event)) {
      event.preventDefault()
      if (canSubmit) onSubmit()
    } else if (event.key === 'Escape' && onCancel) {
      event.preventDefault()
      onCancel()
    }
  }

  const SubmitIcon = submitIcon === 'check' ? Check : submitIcon === 'lock' ? Lock : ArrowUp
  const toggle = (
    <IconButton
      variant="field"
      label={expanded ? collapseLabel : expandLabel}
      disabled={disabled}
      icon={expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
      onClick={() => {
        onExpandedChange(!expanded)
        localRef.current?.focus()
      }}
    />
  )

  return (
    <section className={`ws-composer${expanded ? ' ws-composer--expanded' : ''}${disabled ? ' ws-composer--disabled' : ''}`}>
      <div className="ws-composer__top">{top}</div>
      <div className="ws-composer__box">
        <label className="ws-composer__label">
          <span className="ws-sr-only">{label}</span>
          <textarea
            ref={setRef}
            className={`ws-composer__input${value.trim() ? ' ws-composer__input--filled' : ''}`}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            rows={1}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            onFocus={onFocus}
            onPaste={onPaste}
          />
        </label>
        {expanded ? null : toggle}
        {expanded ? null : (
          <IconButton
            variant="solid"
            label={submitLabel}
            disabled={disabled || !canSubmit}
            icon={<SubmitIcon size={18} strokeWidth={submitIcon === 'check' ? 2.5 : 2.25} aria-hidden="true" />}
            onClick={onSubmit}
          />
        )}
      </div>
      {expanded ? (
        <div className="ws-composer__footer">
          <span className="ws-composer__hint">{hintLong ?? hint}</span>
          {toggle}
          <Button size="sm" disabled={disabled || !canSubmit} onClick={onSubmit} aria-label={submitLabel}>{submitLongLabel}</Button>
        </div>
      ) : (
        <span className="ws-composer__hint">{hint}</span>
      )}
    </section>
  )
}

export type QuoteAttachmentProps = {
  text: string
  removeLabel: string
  onRemove: () => void
}

/** The selected page text that will be attached, on the yellow quote background. */
export function QuoteAttachment({ text, removeLabel, onRemove }: QuoteAttachmentProps) {
  return (
    <div className="ws-attach">
      <blockquote className="ws-attach__quote">{text}</blockquote>
      <IconButton variant="mark" size="sm" label={removeLabel} icon={<X size={15} aria-hidden="true" />} onClick={onRemove} />
    </div>
  )
}

export type EditingBarProps = {
  text: string
  cancelLabel: string
  onCancel: () => void
}

/** "오후 2:21 메모를 고치는 중" above the input while an existing memo is edited. */
export function EditingBar({ text, cancelLabel, onCancel }: EditingBarProps) {
  return (
    <div className="ws-composer__editing" role="status">
      <Pencil size={14} aria-hidden="true" />
      <span className="ws-composer__editing-text">{text}</span>
      <Button variant="text" onClick={onCancel}>{cancelLabel}</Button>
    </div>
  )
}
