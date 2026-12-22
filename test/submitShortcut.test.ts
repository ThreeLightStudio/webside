import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createShortcutState,
  createSubmitShortcutController,
  endComposition,
  handleShortcutKeyDown,
  isImeKeyEvent,
  isSubmitShortcutKey,
  startComposition
} from '../src/ui/useSubmitShortcut'
import type { KeyEventLike, SubmitShortcutTarget } from '../src/ui/useSubmitShortcut'

type KeyInit = Partial<KeyEventLike> & {
  nativeIsComposing?: boolean
  nativeKeyCode?: number
}

function key(init: KeyInit = {}): KeyEventLike & { preventDefault: ReturnType<typeof vi.fn>; stopPropagation: ReturnType<typeof vi.fn> } {
  const preventDefault = vi.fn()
  const stopPropagation = vi.fn()
  return {
    key: init.key ?? '',
    code: init.code,
    keyCode: init.keyCode,
    metaKey: init.metaKey ?? false,
    ctrlKey: init.ctrlKey ?? false,
    altKey: init.altKey ?? false,
    repeat: init.repeat ?? false,
    isComposing: init.isComposing,
    nativeEvent: init.nativeEvent ?? (
      init.nativeIsComposing !== undefined || init.nativeKeyCode !== undefined
        ? { isComposing: init.nativeIsComposing, keyCode: init.nativeKeyCode }
        : undefined
    ),
    preventDefault,
    stopPropagation
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('isSubmitShortcutKey & isImeKeyEvent', () => {
  it('matches Cmd+Enter and Ctrl+Enter without Alt', () => {
    expect(isSubmitShortcutKey(key({ key: 'Enter', metaKey: true }))).toBe(true)
    expect(isSubmitShortcutKey(key({ key: 'Enter', ctrlKey: true }))).toBe(true)
    expect(isSubmitShortcutKey(key({ key: 'Enter', metaKey: true, altKey: true }))).toBe(false)
    expect(isSubmitShortcutKey(key({ key: 'Enter' }))).toBe(false)
  })

  it('matches Enter reported as Process during IME composition by physical code', () => {
    expect(isSubmitShortcutKey(key({ key: 'Process', code: 'Enter', ctrlKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))).toBe(true)
    expect(isSubmitShortcutKey(key({ key: 'Process', code: 'NumpadEnter', metaKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))).toBe(true)
    expect(isSubmitShortcutKey(key({ key: 'Process', code: 'KeyA', metaKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))).toBe(false)
  })

  it('detects active composition or Safari post-composition keyCode 229', () => {
    expect(isImeKeyEvent(key({ key: 'Enter', nativeIsComposing: true }))).toBe(true)
    expect(isImeKeyEvent(key({ key: 'Escape', nativeKeyCode: 229 }))).toBe(true)
    expect(isImeKeyEvent(key({ key: 'Escape', keyCode: 27 }), true)).toBe(true)
    expect(isImeKeyEvent(key({ key: 'Escape', keyCode: 27 }), false)).toBe(false)
  })
})

describe('handleShortcutKeyDown state transitions', () => {
  it('defers Cmd/Ctrl+Enter while composing and remembers it until compositionend', () => {
    const state = createShortcutState()
    startComposition(state)

    expect(handleShortcutKeyDown(state, key({ key: 'Meta', keyCode: 91, nativeIsComposing: true }))).toBe('ignore')
    expect(handleShortcutKeyDown(state, key({ key: 'Enter', metaKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))).toBe('defer')
    expect(state.pendingSubmit).toBe(true)

    // Key repeat while holding Cmd+Enter during composition does not wipe the pending submit.
    expect(handleShortcutKeyDown(state, key({ key: 'Enter', metaKey: true, repeat: true, nativeIsComposing: true, nativeKeyCode: 229 }))).toBe('ignore')
    expect(state.pendingSubmit).toBe(true)

    expect(endComposition(state)).toBe(true)
    expect(state.composing).toBe(false)
    expect(state.pendingSubmit).toBe(false)
  })

  it('submits immediately when compositionend already fired (Safari keyCode 229 quirk)', () => {
    const state = createShortcutState()
    startComposition(state)
    expect(endComposition(state)).toBe(false)

    expect(handleShortcutKeyDown(state, key({ key: 'Enter', metaKey: true, nativeIsComposing: false, nativeKeyCode: 229 }))).toBe('submit')
  })

  it('ignores Escape during composition or keyCode 229, and cancels outside composition', () => {
    const state = createShortcutState()
    startComposition(state)

    expect(handleShortcutKeyDown(state, key({ key: 'Escape', keyCode: 27, nativeIsComposing: true }))).toBe('ignore')
    expect(endComposition(state)).toBe(false)

    // Safari fires keydown with keyCode 229 right after compositionend when Escape cancels IME.
    expect(handleShortcutKeyDown(state, key({ key: 'Escape', nativeIsComposing: false, nativeKeyCode: 229 }))).toBe('ignore')
    expect(handleShortcutKeyDown(state, key({ key: 'Escape', keyCode: 27, nativeIsComposing: false }))).toBe('cancel')
  })

  it('does not treat modified Escape as cancel', () => {
    const state = createShortcutState()
    expect(handleShortcutKeyDown(state, key({ key: 'Escape', metaKey: true }))).toBe('ignore')
    expect(handleShortcutKeyDown(state, key({ key: 'Escape', ctrlKey: true }))).toBe('ignore')
  })
})

describe('createSubmitShortcutController', () => {
  function setup(initialValue = '', options: { canSubmit?: (value: string) => boolean; withCancel?: boolean; disabled?: boolean } = {}) {
    let value = initialValue
    let disabled = options.disabled ?? false
    const submitted: string[] = []
    const onCancel = options.withCancel ? vi.fn() : undefined
    const onChange = vi.fn((next: string) => {
      value = next
    })
    const canSubmitFor = options.canSubmit ?? ((text: string) => text.trim() !== '')
    const getTarget = (): SubmitShortcutTarget => ({
      value,
      onChange,
      canSubmit: canSubmitFor(value),
      onSubmit: () => submitted.push(value),
      onCancel,
      disabled
    })
    const controller = createSubmitShortcutController(getTarget)
    return {
      controller,
      submitted,
      onChange,
      onCancel,
      setValue: (next: string) => { value = next },
      setDisabled: (next: boolean) => { disabled = next }
    }
  }

  it('saves on the first Cmd+Enter with Korean IME when text is already committed in value', () => {
    vi.useFakeTimers()
    const { controller, submitted, setValue } = setup('')

    // Chrome on macOS Korean 2-Set sequence from issue #28:
    controller.onCompositionStart()
    setValue('안녕')
    const metaDown = key({ key: 'Meta', keyCode: 91, nativeIsComposing: true })
    const enterDown = key({ key: 'Enter', keyCode: 229, metaKey: true, nativeIsComposing: true })
    controller.onKeyDown(metaDown)
    controller.onKeyDown(enterDown)

    expect(enterDown.preventDefault).not.toHaveBeenCalled()
    expect(submitted).toEqual([])

    controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    vi.runAllTimers()

    expect(submitted).toEqual(['안녕'])
  })

  it('syncs the committed syllable on compositionend if React state did not have it yet', () => {
    vi.useFakeTimers()
    const { controller, submitted, onChange } = setup('안')

    controller.onCompositionStart()
    controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))
    controller.onCompositionEnd({ currentTarget: { value: '안녕' } })

    expect(onChange).toHaveBeenCalledWith('안녕')
    expect(submitted).toEqual([])

    vi.runAllTimers()
    expect(submitted).toEqual(['안녕'])
  })

  it('waits for a trailing input update after compositionend before reading value and canSubmit', () => {
    vi.useFakeTimers()
    // Initial empty input -> canSubmit is false when Cmd+Enter arrives during composition.
    const { controller, submitted, setValue } = setup('')

    controller.onCompositionStart()
    controller.onKeyDown(key({ key: 'Enter', ctrlKey: true, nativeIsComposing: true, nativeKeyCode: 229 }))
    // Browser dispatches compositionend before input updates the value:
    controller.onCompositionEnd({ currentTarget: { value: '' } })
    setValue('안')

    expect(submitted).toEqual([])
    vi.runAllTimers()
    expect(submitted).toEqual(['안'])
  })

  it('does not submit after compositionend when the committed text is still blank', () => {
    vi.useFakeTimers()
    const { controller, submitted } = setup('')

    controller.onCompositionStart()
    controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    controller.onCompositionEnd({ currentTarget: { value: '   ' } })
    vi.runAllTimers()

    expect(submitted).toEqual([])
  })

  it('submits synchronously outside composition and does not duplicate a pending commit', () => {
    vi.useFakeTimers()
    const { controller, submitted, setValue } = setup('hello')

    const normal = key({ key: 'Enter', metaKey: true, nativeIsComposing: false })
    controller.onKeyDown(normal)
    expect(normal.preventDefault).toHaveBeenCalledTimes(1)
    expect(submitted).toEqual(['hello'])

    // If a second non-composing Cmd+Enter arrives right after compositionend before the timer fires, submit only once.
    controller.onCompositionStart()
    setValue('안녕')
    controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: false }))
    vi.runAllTimers()

    expect(submitted).toEqual(['hello', '안녕'])
  })

  it('keeps the editor open when Escape is pressed during composition, and closes on the next Escape', () => {
    const { controller, onCancel } = setup('안녕', { withCancel: true })

    controller.onCompositionStart()
    const composingEsc = key({ key: 'Escape', keyCode: 27, nativeIsComposing: true })
    controller.onKeyDown(composingEsc)
    expect(composingEsc.preventDefault).not.toHaveBeenCalled()
    expect(composingEsc.stopPropagation).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()

    controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    const normalEsc = key({ key: 'Escape', keyCode: 27, nativeIsComposing: false })
    controller.onKeyDown(normalEsc)
    expect(normalEsc.preventDefault).toHaveBeenCalledTimes(1)
    expect(normalEsc.stopPropagation).toHaveBeenCalledTimes(1)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('leaves Escape unhandled when onCancel is omitted', () => {
    const { controller } = setup('안녕', { withCancel: false })
    const esc = key({ key: 'Escape', keyCode: 27, nativeIsComposing: false })
    controller.onKeyDown(esc)
    expect(esc.preventDefault).not.toHaveBeenCalled()
    expect(esc.stopPropagation).not.toHaveBeenCalled()
  })

  it('cancels a pending deferred submit if Escape, typing, blur, or disable occurs before the timer fires', () => {
    vi.useFakeTimers()

    const s1 = setup('안녕', { withCancel: true })
    s1.controller.onCompositionStart()
    s1.controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    s1.controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    s1.controller.onKeyDown(key({ key: 'Escape' }))
    vi.runAllTimers()
    expect(s1.submitted).toEqual([])
    expect(s1.onCancel).toHaveBeenCalledTimes(1)

    const s2 = setup('안녕')
    s2.controller.onCompositionStart()
    s2.controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    s2.controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    s2.controller.onBlur()
    vi.runAllTimers()
    expect(s2.submitted).toEqual([])

    const s3 = setup('안녕')
    s3.controller.onCompositionStart()
    s3.controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    s3.controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    s3.controller.onKeyDown(key({ key: 'a' }))
    vi.runAllTimers()
    expect(s3.submitted).toEqual([])

    const s4 = setup('안녕')
    s4.controller.onCompositionStart()
    s4.controller.onKeyDown(key({ key: 'Enter', metaKey: true, nativeIsComposing: true }))
    s4.controller.onCompositionEnd({ currentTarget: { value: '안녕' } })
    s4.setDisabled(true)
    vi.runAllTimers()
    expect(s4.submitted).toEqual([])
  })
})
