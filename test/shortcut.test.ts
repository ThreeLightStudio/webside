import { describe, expect, it } from 'vitest'
import { saveShortcutLabel } from '../src/shortcut'

describe('save shortcut label', () => {
  it('uses the command key on Apple platforms and Ctrl+Enter elsewhere', () => {
    expect(saveShortcutLabel('MacIntel')).toBe('⌘↵')
    expect(saveShortcutLabel('macOS')).toBe('⌘↵')
    expect(saveShortcutLabel('Win32')).toBe('Ctrl+Enter')
    expect(saveShortcutLabel('Linux x86_64')).toBe('Ctrl+Enter')
    expect(saveShortcutLabel(undefined)).toBe('Ctrl+Enter')
  })
})
