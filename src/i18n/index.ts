import { messages as allNotes } from './allNotes'
import { messages as capture } from './capture'
import { messages as common } from './common'
import { messages as guide } from './guide'
import { messages as picker } from './picker'
import { messages as settings } from './settings'

export const SUPPORTED_LOCALES = ['ko', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const LOCALE_PREFERENCES = ['auto', ...SUPPORTED_LOCALES] as const
export type LocalePreference = (typeof LOCALE_PREFERENCES)[number]

/** One file per area; each exports `{ ko, en }` with the same keys. */
export const MESSAGE_AREAS = { common, capture, allNotes, settings, picker, guide }

const messages = {
  ko: { ...common.ko, ...capture.ko, ...allNotes.ko, ...settings.ko, ...picker.ko, ...guide.ko },
  en: { ...common.en, ...capture.en, ...allNotes.en, ...settings.en, ...picker.en, ...guide.en }
}

export type MessageKey = keyof typeof messages.ko
export type MessageValues = Record<string, string | number>

export function normalizeLocalePreference(value: unknown): LocalePreference {
  return LOCALE_PREFERENCES.includes(value as LocalePreference) ? value as LocalePreference : 'auto'
}

function interpolate(message: string, values: MessageValues = {}) {
  return message.replace(/\{(\w+)\}/g, (placeholder, key: string) => String(values[key] ?? placeholder))
}

export function normalizeLocale(value: string | undefined): Locale {
  return value?.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

export function getBrowserLocale() {
  if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) {
    return chrome.i18n.getUILanguage()
  }
  return typeof navigator !== 'undefined' ? navigator.language : undefined
}

export function resolveLocale(preference: LocalePreference, browserLocale = getBrowserLocale()): Locale {
  return preference === 'auto' ? normalizeLocale(browserLocale) : preference
}

export type Translate = (key: MessageKey, values?: MessageValues) => string

export function createI18n(locale: Locale) {
  const translate: Translate = (key, values) => interpolate(messages[locale][key], values)
  return {
    locale,
    t: translate,
    formatDate: (value: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', options).format(value)
  }
}
