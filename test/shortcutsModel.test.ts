import { describe, expect, it } from 'vitest'
import {
  CHROME_SHORTCUTS_URL,
  formatKeysText,
  guideActionLabel,
  isChromeShortcutsUrl,
  parseShortcutKeys,
  resolveShortcutStatuses
} from '../src/shortcutsModel'

describe('isChromeShortcutsUrl', () => {
  it('matches Chrome extension shortcuts URLs and rejects others', () => {
    expect(isChromeShortcutsUrl(CHROME_SHORTCUTS_URL)).toBe(true)
    expect(isChromeShortcutsUrl('chrome://extensions/shortcuts/')).toBe(true)
    expect(isChromeShortcutsUrl('chrome://extensions/shortcuts?foo=1')).toBe(true)
    expect(isChromeShortcutsUrl('chrome://extensions')).toBe(false)
    expect(isChromeShortcutsUrl('https://example.com')).toBe(false)
    expect(isChromeShortcutsUrl(undefined)).toBe(false)
  })
})

describe('parseShortcutKeys', () => {
  it('parses macOS glyph strings and Alt+Shift strings', () => {
    expect(parseShortcutKeys('⌥⇧P', true)).toEqual(['⌥', '⇧', 'P'])
    expect(parseShortcutKeys('Alt+Shift+P', true)).toEqual(['⌥', '⇧', 'P'])
    expect(parseShortcutKeys('Alt+Shift+P', false)).toEqual(['Alt', 'Shift', 'P'])
    expect(parseShortcutKeys('⌥⇧P', false)).toEqual(['Alt', 'Shift', 'P'])
    expect(parseShortcutKeys('', true)).toEqual([])
  })
})

describe('resolveShortcutStatuses', () => {
  it('flags unassigned commands and exposes their default keys', () => {
    const summary = resolveShortcutStatuses(
      [
        { name: 'toggle-side-panel', shortcut: '⌥L' },
        { name: 'start-area-picker', shortcut: '⌥⇧L' },
        { name: 'capture-full-page', shortcut: '' }
      ],
      'macOS'
    )
    expect(summary.missingCount).toBe(1)
    expect(summary.firstMissing?.name).toBe('capture-full-page')
    expect(summary.firstMissing?.defaultText).toBe('⌥⇧P')
    expect(summary.findKeys).toEqual(['⌘', 'F'])
    expect(formatKeysText(summary.findKeys, summary.apple)).toBe('⌘F')
  })

  it('uses Windows/Linux key names on non-Apple platforms', () => {
    const summary = resolveShortcutStatuses(
      [
        { name: 'toggle-side-panel', shortcut: 'Alt+L' },
        { name: 'start-area-picker', shortcut: 'Alt+Shift+L' },
        { name: 'capture-full-page', shortcut: '' }
      ],
      'Win32'
    )
    expect(summary.firstMissing?.defaultText).toBe('Alt+Shift+P')
    expect(summary.findKeys).toEqual(['Ctrl', 'F'])
    expect(formatKeysText(summary.findKeys, summary.apple)).toBe('Ctrl+F')
  })

  it('falls back to defaults in Chrome command order outside extension runtime', () => {
    const summary = resolveShortcutStatuses(undefined, 'macOS')
    expect(summary.missingCount).toBe(0)
    expect(summary.items.map((item) => item.name)).toEqual([
      'capture-full-page',
      'start-area-picker',
      'toggle-side-panel'
    ])
    expect(summary.items[0]?.boundKeys).toEqual(['⌥', '⇧', 'P'])
    expect(summary.items[2]?.chromeLabel).toBe('Open or close the side panel')
  })

  it('formats guide action label cleanly for English and Korean UI', () => {
    expect(guideActionLabel('Open or close the side panel', 'Open or close the side panel')).toBe('Open or close the side panel')
    expect(guideActionLabel('옆 칸 열고 닫기', 'Open or close the side panel')).toBe('옆 칸 열고 닫기 (Open or close the side panel)')
  })
})
