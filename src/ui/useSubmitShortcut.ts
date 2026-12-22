import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CompositionEvent, KeyboardEvent } from 'react'

export type KeyEventLike = {
  key: string
  code?: string
  keyCode?: number
  metaKey: boolean
  ctrlKey: boolean
  altKey?: boolean
  repeat?: boolean
  isComposing?: boolean
  nativeEvent?: {
    isComposing?: boolean
    keyCode?: number
  }
  preventDefault?: () => void
  stopPropagation?: () => void
}

export type CompositionEndEventLike = {
  currentTarget: {
    value: string
  }
}

export type ShortcutState = {
  composing: boolean
  pendingSubmit: boolean
}

export type ShortcutAction = 'submit' | 'defer' | 'cancel' | 'ignore'

export type SubmitShortcutTarget = {
  value: string
  onChange: (value: string) => void
  canSubmit: boolean
  onSubmit: () => void
  onCancel?: () => void
  disabled?: boolean
}

export type TextareaShortcutProps = {
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onCompositionStart: () => void
  onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => void
  onBlur: () => void
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock', 'OS'])
const IME_PROCESS_KEY_CODE = 229

function isComposingEvent(event: KeyEventLike): boolean {
  return Boolean(event.nativeEvent?.isComposing || event.isComposing)
}

function eventKeyCode(event: KeyEventLike): number | undefined {
  return event.nativeEvent?.keyCode ?? event.keyCode
}

/** Whether the key event happened while an IME composition is active or just ended (Safari keyCode 229). */
export function isImeKeyEvent(event: KeyEventLike, composing = false): boolean {
  return composing || isComposingEvent(event) || eventKeyCode(event) === IME_PROCESS_KEY_CODE
}

/** Whether the key event is Cmd/Ctrl+Enter (including Enter reported as Process during IME composition). */
export function isSubmitShortcutKey(event: KeyEventLike, imeProcessed = isImeKeyEvent(event)): boolean {
  if (event.altKey || !(event.metaKey || event.ctrlKey)) return false
  if (event.key === 'Enter') return true
  return imeProcessed && (event.code === 'Enter' || event.code === 'NumpadEnter')
}

export function createShortcutState(): ShortcutState {
  return { composing: false, pendingSubmit: false }
}

export function startComposition(state: ShortcutState): void {
  state.composing = true
  state.pendingSubmit = false
}

export function resetShortcutState(state: ShortcutState): void {
  state.composing = false
  state.pendingSubmit = false
}

/**
 * Classifies a keydown event and remembers Cmd/Ctrl+Enter pressed while an IME
 * composition is active so submission can wait until compositionend commits the text.
 */
export function handleShortcutKeyDown(state: ShortcutState, event: KeyEventLike): ShortcutAction {
  if (MODIFIER_KEYS.has(event.key)) return 'ignore'
  const composing = state.composing || isComposingEvent(event)
  const imeProcessed = isImeKeyEvent(event, composing)
  if (isSubmitShortcutKey(event, imeProcessed)) {
    if (event.repeat) return 'ignore'
    if (composing) {
      state.pendingSubmit = true
      return 'defer'
    }
    state.pendingSubmit = false
    return 'submit'
  }
  state.pendingSubmit = false
  if (event.key === 'Escape' && !event.metaKey && !event.ctrlKey && !event.altKey && !imeProcessed) {
    return 'cancel'
  }
  return 'ignore'
}

export function endComposition(state: ShortcutState): boolean {
  const shouldSubmit = state.pendingSubmit
  state.composing = false
  state.pendingSubmit = false
  return shouldSubmit
}

export type SubmitShortcutController = {
  onKeyDown: (event: KeyEventLike) => void
  onCompositionStart: () => void
  onCompositionEnd: (event: CompositionEndEventLike) => void
  onBlur: () => void
  reset: () => void
}

/**
 * Coordinates keydown and IME composition events for a controlled textarea so
 * Cmd/Ctrl+Enter during composition submits after compositionend commits the text,
 * and Escape during composition is left to the IME instead of closing the editor.
 */
export function createSubmitShortcutController(getTarget: () => SubmitShortcutTarget): SubmitShortcutController {
  const state = createShortcutState()
  let timer: ReturnType<typeof setTimeout> | undefined

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  const reset = () => {
    clearTimer()
    resetShortcutState(state)
  }

  const onKeyDown = (event: KeyEventLike) => {
    const target = getTarget()
    if (target.disabled) return
    const action = handleShortcutKeyDown(state, event)
    if (action === 'submit') {
      clearTimer()
      event.preventDefault?.()
      if (target.canSubmit) target.onSubmit()
    } else if (action === 'cancel') {
      clearTimer()
      if (target.onCancel) {
        event.preventDefault?.()
        event.stopPropagation?.()
        target.onCancel()
      }
    } else if (action === 'ignore' && !state.pendingSubmit && !MODIFIER_KEYS.has(event.key) && !event.repeat) {
      clearTimer()
    }
  }

  const onCompositionStart = () => {
    clearTimer()
    startComposition(state)
  }

  const onCompositionEnd = (event: CompositionEndEventLike) => {
    const target = getTarget()
    const shouldSubmit = endComposition(state)
    if (!shouldSubmit || target.disabled) return
    const committed = event.currentTarget.value
    if (committed !== target.value) {
      target.onChange(committed)
    }
    clearTimer()
    // Wait one macrotask so any trailing input event and React state commit finish before submitting.
    timer = setTimeout(() => {
      timer = undefined
      const latest = getTarget()
      if (!latest.disabled && latest.canSubmit) {
        latest.onSubmit()
      }
    }, 0)
  }

  const onBlur = () => {
    reset()
  }

  return { onKeyDown, onCompositionStart, onCompositionEnd, onBlur, reset }
}

/**
 * Shared Cmd/Ctrl+Enter and Escape handling for note textareas with IME composition support.
 */
export function useSubmitShortcut(options: SubmitShortcutTarget): TextareaShortcutProps {
  const latestRef = useRef(options)
  useLayoutEffect(() => {
    latestRef.current = options
  })

  const [controller] = useState(() => createSubmitShortcutController(() => latestRef.current))

  useEffect(() => {
    if (options.disabled) controller.reset()
  }, [options.disabled, controller])

  useEffect(() => () => controller.reset(), [controller])

  return useMemo(() => ({
    onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => controller.onKeyDown(event),
    onCompositionStart: () => controller.onCompositionStart(),
    onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => controller.onCompositionEnd(event),
    onBlur: () => controller.onBlur()
  }), [controller])
}
