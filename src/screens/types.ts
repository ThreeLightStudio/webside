import type { createI18n } from '../i18n'
import type { LocalePreference } from '../i18n'
import type { Kv } from '../store/kv'
import type { ActiveTab, ChromeSurface, PageMemo } from '../types'

export type ScreenName = 'capture' | 'allNotes' | 'settings' | 'shortcutsGuide'

/** A part of a screen to bring into view when the screen opens. */
export type ScreenFocus = 'quotes'

/** What the app shell hands to every screen. */
export type ScreenProps = {
  kv: Kv
  surface: ChromeSurface
  /** All memos, newest first. Kept current by the shell. */
  memos: PageMemo[]
  /** Re-reads the memos now; call after a write (storage events may not reach this window everywhere). */
  refreshMemos: () => Promise<void>
  activeTab: ActiveTab | null
  i18n: ReturnType<typeof createI18n>
  localePreference: LocalePreference
  navigate: (screen: ScreenName, focus?: ScreenFocus) => void
  /** Set when the screen was opened to show one part of it. */
  focus?: ScreenFocus
}
