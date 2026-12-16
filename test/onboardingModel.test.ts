import { describe, expect, it } from 'vitest'
import {
  dismissGuideBanner,
  GUIDE_NOTICE_SNOOZE_MS,
  GUIDE_NOTICE_VERSION,
  hasUnreadGuideNotice,
  markGuideRead,
  nextNoticeOnInstalled,
  shouldShowGuideBanner
} from '../src/onboardingModel'
import { isGuideUrl, pageHostLabel } from '../src/pageRules'

const T0 = Date.parse('2026-12-16T00:00:00.000Z')

describe('shouldShowGuideBanner', () => {
  it('shows unread install or update notices immediately', () => {
    expect(shouldShowGuideBanner({ kind: 'install' }, T0)).toBe('install')
    expect(shouldShowGuideBanner({ kind: 'update' }, T0)).toBe('update')
  })

  it('hides for 24h after dismiss and re-shows once 24h has passed until read', () => {
    const snoozed = dismissGuideBanner({ kind: 'update' }, new Date(T0))
    expect(shouldShowGuideBanner(snoozed, T0 + GUIDE_NOTICE_SNOOZE_MS - 1000)).toBeUndefined()
    expect(shouldShowGuideBanner(snoozed, T0 + GUIDE_NOTICE_SNOOZE_MS)).toBe('update')
    // Dismissing again snoozes another 24h and still re-shows afterwards.
    const snoozedAgain = dismissGuideBanner(snoozed, new Date(T0 + GUIDE_NOTICE_SNOOZE_MS))
    expect(shouldShowGuideBanner(snoozedAgain, T0 + GUIDE_NOTICE_SNOOZE_MS * 2)).toBe('update')
  })

  it('stays permanently hidden for the current version once read, and reappears on a newer version', () => {
    const read = markGuideRead({ kind: 'install' }, GUIDE_NOTICE_VERSION)
    expect(shouldShowGuideBanner(read, T0 + GUIDE_NOTICE_SNOOZE_MS * 10, GUIDE_NOTICE_VERSION)).toBeUndefined()
    expect(shouldShowGuideBanner(read, T0, '0.9.0')).toBe('install')
  })

  it('tracks unread badge state even while the banner is snoozed, and clears once read', () => {
    const snoozed = dismissGuideBanner({ kind: 'update' }, new Date(T0))
    expect(hasUnreadGuideNotice(snoozed, GUIDE_NOTICE_VERSION)).toBe(true)
    const read = markGuideRead(snoozed, GUIDE_NOTICE_VERSION)
    expect(hasUnreadGuideNotice(read, GUIDE_NOTICE_VERSION)).toBe(false)
    expect(hasUnreadGuideNotice(read, '0.9.0')).toBe(true)
  })
})

describe('nextNoticeOnInstalled', () => {
  it('sets install on fresh install and update on update unless already read', () => {
    expect(nextNoticeOnInstalled(undefined, 'install')).toEqual({ kind: 'install' })
    expect(nextNoticeOnInstalled({ kind: 'install', readVersion: '0.7.0' }, 'update', '0.8.0')).toEqual({ kind: 'update' })
    expect(nextNoticeOnInstalled({ kind: 'update', readVersion: '0.8.0' }, 'update', '0.8.0')).toEqual({ kind: 'update', readVersion: '0.8.0' })
  })
})

describe('guide URL rules', () => {
  it('recognizes extension and local guide.html URLs and labels them Webside', () => {
    const extUrl = 'chrome-extension://abcdefghijklmnop/guide.html?tab=whats-new'
    expect(isGuideUrl(extUrl)).toBe(true)
    expect(pageHostLabel(extUrl)).toBe('Webside')
    expect(isGuideUrl('https://example.com/guide.html')).toBe(false)
  })
})
