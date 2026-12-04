import { describe, expect, it } from 'vitest'
import { createI18n, MESSAGE_AREAS, normalizeLocale, normalizeLocalePreference, resolveLocale } from '../src/i18n'

describe('i18n', () => {
  it('normalizes supported browser language tags', () => {
    expect(normalizeLocale('ko-KR')).toBe('ko')
    expect(normalizeLocale('en-US')).toBe('en')
    expect(normalizeLocale('fr-FR')).toBe('en')
    expect(normalizeLocale(undefined)).toBe('en')
  })

  it('resolves an explicit preference before the browser language', () => {
    expect(normalizeLocalePreference('ko')).toBe('ko')
    expect(normalizeLocalePreference('invalid')).toBe('auto')
    expect(resolveLocale('auto', 'ko-KR')).toBe('ko')
    expect(resolveLocale('auto', 'en-US')).toBe('en')
    expect(resolveLocale('ko', 'en-US')).toBe('ko')
    expect(resolveLocale('en', 'ko-KR')).toBe('en')
  })

  it('interpolates dynamic values in each locale', () => {
    expect(createI18n('ko').t('capture.copied', { count: 3 })).toBe('메모 3개를 복사했습니다')
    expect(createI18n('en').t('capture.copied', { count: 3 })).toBe('Copied 3 notes')
    expect(createI18n('en').t('capture.summary', { host: 'example.com', count: 2 })).toBe('example.com · 2 notes')
  })

  it('leaves an unknown placeholder visible instead of printing "undefined"', () => {
    expect(createI18n('en').t('capture.hint', {})).toContain('{shortcut}')
  })

  it('formats dates using the selected locale', () => {
    const date = new Date('2026-08-13T00:00:00.000Z')
    expect(createI18n('ko').formatDate(date, { timeZone: 'UTC', dateStyle: 'medium' })).toContain('2026')
    expect(createI18n('en').formatDate(date, { timeZone: 'UTC', dateStyle: 'medium' })).toContain('2026')
  })
})

describe('message areas', () => {
  const placeholders = (message: string) => [...message.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

  for (const [area, messages] of Object.entries(MESSAGE_AREAS)) {
    it(`${area}: ko and en have identical keys and placeholders`, () => {
      const ko = messages.ko as Record<string, string>
      const en = messages.en as Record<string, string>
      expect(Object.keys(en).sort()).toEqual(Object.keys(ko).sort())
      for (const key of Object.keys(ko)) {
        expect(en[key], key).not.toBe('')
        expect(placeholders(en[key] as string), key).toEqual(placeholders(ko[key] as string))
      }
    })
  }

  it('no key is defined in two areas', () => {
    const keys = Object.values(MESSAGE_AREAS).flatMap((messages) => Object.keys(messages.ko))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('names the app Webside, never the old product names', () => {
    for (const messages of Object.values(MESSAGE_AREAS)) {
      for (const text of [...Object.values(messages.ko), ...Object.values(messages.en)]) {
        expect(text).not.toMatch(/Context Shelf|Context OS/)
      }
    }
  })
})
