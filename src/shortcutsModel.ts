import type { MessageKey } from './i18n'
import { isApplePlatform } from './settingsModel'

export const EXTENSION_DISPLAY_NAME = 'Webside - Notes Beside the Page'
export const CHROME_SHORTCUTS_URL = 'chrome://extensions/shortcuts'

export type CommandId = 'toggle-side-panel' | 'start-area-picker' | 'capture-full-page'

export type CommandDescriptor = {
  name: CommandId
  labelKey: MessageKey
  /** Exact description shown by Chrome on chrome://extensions/shortcuts. */
  chromeDescription: string
  defaultApple: string[]
  defaultOther: string[]
}

/** Ordered to match Chrome's `chrome://extensions/shortcuts` list (alphabetical by command id). */
export const WEBSIDE_COMMANDS: readonly CommandDescriptor[] = [
  {
    name: 'capture-full-page',
    labelKey: 'settings.shortcutFullPage',
    chromeDescription: 'Capture the full page',
    defaultApple: ['⌥', '⇧', 'P'],
    defaultOther: ['Alt', 'Shift', 'P']
  },
  {
    name: 'start-area-picker',
    labelKey: 'settings.shortcutPick',
    chromeDescription: 'Pick an area on the page',
    defaultApple: ['⌥', '⇧', 'L'],
    defaultOther: ['Alt', 'Shift', 'L']
  },
  {
    name: 'toggle-side-panel',
    labelKey: 'settings.shortcutToggle',
    chromeDescription: 'Open or close the side panel',
    defaultApple: ['⌥', 'L'],
    defaultOther: ['Alt', 'L']
  }
] as const

export type ShortcutStatus = {
  name: CommandId
  labelKey: MessageKey
  /** Exact label Chrome shows on chrome://extensions/shortcuts. */
  chromeLabel: string
  boundKeys: string[]
  defaultKeys: string[]
  defaultText: string
  missing: boolean
}

export type ShortcutSummary = {
  items: ShortcutStatus[]
  missingCount: number
  firstMissing: ShortcutStatus | undefined
  apple: boolean
  findKeys: string[]
  pasteKeys: string[]
}

export function isChromeShortcutsUrl(url: string | undefined): boolean {
  if (!url) return false
  return /^chrome:\/\/extensions\/shortcuts(?:\/|\?|#|$)/i.test(url.trim())
}

const APPLE_GLYPHS: Record<string, string> = {
  alt: '⌥',
  option: '⌥',
  shift: '⇧',
  command: '⌘',
  cmd: '⌘',
  meta: '⌘',
  ctrl: '⌃',
  control: '⌃',
  macctrl: '⌃'
}

const OTHER_NAMES: Record<string, string> = {
  '⌥': 'Alt',
  '⇧': 'Shift',
  '⌘': 'Ctrl',
  '⌃': 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  command: 'Ctrl',
  ctrl: 'Ctrl',
  control: 'Ctrl'
}

/** Splits Chrome's command shortcut string (e.g. "⌥⇧P" or "Alt+Shift+P") into keycap tokens. */
export function parseShortcutKeys(shortcut: string | undefined, apple: boolean): string[] {
  const trimmed = (shortcut ?? '').trim()
  if (!trimmed) return []
  if (trimmed.includes('+')) {
    return trimmed
      .split('+')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const lower = part.toLowerCase()
        if (apple && APPLE_GLYPHS[lower]) return APPLE_GLYPHS[lower]
        if (!apple && OTHER_NAMES[lower]) return OTHER_NAMES[lower]
        return part.length === 1 ? part.toUpperCase() : part
      })
  }
  // Chrome on macOS returns concatenated modifier glyphs followed by the key, e.g. "⌥⇧P" or "⌥Space".
  const tokens: string[] = []
  let rest = trimmed
  const modifierPattern = /^[⌘⌥⇧⌃]/u
  while (modifierPattern.test(rest)) {
    const glyph = rest[0]
    tokens.push(apple ? glyph : (OTHER_NAMES[glyph] ?? glyph))
    rest = rest.slice(1)
  }
  if (rest) tokens.push(rest.length === 1 ? rest.toUpperCase() : rest)
  return tokens
}

export function formatKeysText(keys: string[], apple: boolean): string {
  return apple ? keys.join('') : keys.join('+')
}

/** Formats an action name for the shortcuts guide so non-English users can match Chrome's left-side label. */
export function guideActionLabel(localizedLabel: string, chromeLabel: string): string {
  if (!chromeLabel || localizedLabel.trim().toLowerCase() === chromeLabel.trim().toLowerCase()) {
    return chromeLabel || localizedLabel
  }
  return `${localizedLabel} (${chromeLabel})`
}

/**
 * Resolves live Chrome command bindings against Webside's 3 commands.
 * When `commands` is `undefined` (outside Chrome extension runtime), defaults are shown as active.
 */
export function resolveShortcutStatuses(
  commands: ReadonlyArray<{ name?: string; description?: string; shortcut?: string }> | undefined,
  platform: string | undefined
): ShortcutSummary {
  const apple = isApplePlatform(platform)
  const byName = commands
    ? new Map(commands.filter((c) => c.name).map((c) => [c.name as string, c]))
    : undefined

  const items: ShortcutStatus[] = WEBSIDE_COMMANDS.map((desc) => {
    const defaultKeys = apple ? desc.defaultApple : desc.defaultOther
    const defaultText = formatKeysText(defaultKeys, apple)
    if (!byName) {
      return {
        name: desc.name,
        labelKey: desc.labelKey,
        chromeLabel: desc.chromeDescription,
        boundKeys: defaultKeys,
        defaultKeys,
        defaultText,
        missing: false
      }
    }
    const found = byName.get(desc.name)
    const boundKeys = parseShortcutKeys(found?.shortcut, apple)
    const chromeLabel = found?.description?.trim() || desc.chromeDescription
    return {
      name: desc.name,
      labelKey: desc.labelKey,
      chromeLabel,
      boundKeys,
      defaultKeys,
      defaultText,
      missing: boundKeys.length === 0
    }
  })

  const missingItems = items.filter((item) => item.missing)
  return {
    items,
    missingCount: missingItems.length,
    firstMissing: missingItems[0],
    apple,
    findKeys: apple ? ['⌘', 'F'] : ['Ctrl', 'F'],
    pasteKeys: apple ? ['⌘', 'V'] : ['Ctrl', 'V']
  }
}
