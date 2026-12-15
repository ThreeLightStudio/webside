import { describe, expect, it } from 'vitest'
import { matchMenuShortcut } from '../src/ui/Menu'

const items = [
  { id: 'open' },
  { id: 'copy', shortcut: 'C' },
  { id: 'edit', shortcut: 'E' },
  { id: 'delete', shortcut: 'D' }
]

const key = (init: Partial<{ key: string; code: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; repeat: boolean }>) => ({
  key: init.key ?? '',
  code: init.code ?? '',
  metaKey: init.metaKey ?? false,
  ctrlKey: init.ctrlKey ?? false,
  altKey: init.altKey ?? false,
  repeat: init.repeat ?? false
})

describe('matchMenuShortcut', () => {
  it('matches single-letter shortcuts case-insensitively', () => {
    expect(matchMenuShortcut(items, key({ key: 'c', code: 'KeyC' }))).toBe('copy')
    expect(matchMenuShortcut(items, key({ key: 'E', code: 'KeyE' }))).toBe('edit')
    expect(matchMenuShortcut(items, key({ key: 'd', code: 'KeyD' }))).toBe('delete')
  })

  it('matches physical key codes while Korean IME is active', () => {
    expect(matchMenuShortcut(items, key({ key: 'ㅊ', code: 'KeyC' }))).toBe('copy')
    expect(matchMenuShortcut(items, key({ key: 'ㄷ', code: 'KeyE' }))).toBe('edit')
    expect(matchMenuShortcut(items, key({ key: 'ㅇ', code: 'KeyD' }))).toBe('delete')
  })

  it('ignores events with modifier keys, repeats, or unmatched keys', () => {
    expect(matchMenuShortcut(items, key({ key: 'c', code: 'KeyC', metaKey: true }))).toBeUndefined()
    expect(matchMenuShortcut(items, key({ key: 'c', code: 'KeyC', ctrlKey: true }))).toBeUndefined()
    expect(matchMenuShortcut(items, key({ key: 'e', code: 'KeyE', altKey: true }))).toBeUndefined()
    expect(matchMenuShortcut(items, key({ key: 'd', code: 'KeyD', repeat: true }))).toBeUndefined()
    expect(matchMenuShortcut(items, key({ key: 'x', code: 'KeyX' }))).toBeUndefined()
  })
})
