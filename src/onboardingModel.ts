/**
 * Pure rules and message keys for the onboarding / What's New guide and the
 * side panel notification strip (re-shows every 24 h until read; stays hidden once read).
 */

/** Bump when a release adds user-facing highlights to announce in the yellow banner. */
export const GUIDE_NOTICE_VERSION = '0.8.0'
export const GUIDE_NOTICE_SNOOZE_MS = 24 * 60 * 60 * 1000
export const GUIDE_NOTICE_KEY = 'webside:guide-notice'

/** Runtime messages bridging `guide.html` with the open side panel. */
export const SIDEPANEL_PING_MESSAGE = 'webside:sidepanel-ping'
export const SIDEPANEL_PONG_MESSAGE = 'webside:sidepanel-pong'
export const SIDEPANEL_OPEN_KEY = 'webside:sidepanel-open-at'
export const OPEN_SHORTCUTS_GUIDE_MESSAGE = 'webside:open-shortcuts-guide'
export const SHORTCUTS_GUIDE_PENDING_KEY = 'webside:open-shortcuts-guide-at'

export type GuideNoticeKind = 'install' | 'update'

export type GuideNoticeState = {
  kind?: GuideNoticeKind
  /** Version string the user has opened and read. */
  readVersion?: string
  /** ISO timestamp of the last dismiss without reading (re-shows after 24 h). */
  dismissedAt?: string
}

export function normalizeGuideNotice(value: unknown): GuideNoticeState {
  if (!value || typeof value !== 'object') return {}
  const raw = value as Record<string, unknown>
  const kind = raw.kind === 'install' || raw.kind === 'update' ? raw.kind : undefined
  const readVersion = typeof raw.readVersion === 'string' && raw.readVersion ? raw.readVersion : undefined
  const dismissedAt = typeof raw.dismissedAt === 'string' && !Number.isNaN(Date.parse(raw.dismissedAt)) ? raw.dismissedAt : undefined
  return {
    ...(kind ? { kind } : {}),
    ...(readVersion ? { readVersion } : {}),
    ...(dismissedAt ? { dismissedAt } : {})
  }
}

/**
 * Returns `'install'` or `'update'` when the yellow banner should appear now,
 * or `undefined` when the user has already read this version or snoozed it within 24 h.
 */
export function shouldShowGuideBanner(
  state: GuideNoticeState | undefined,
  nowMs: number,
  version = GUIDE_NOTICE_VERSION
): GuideNoticeKind | undefined {
  if (state?.readVersion === version) return undefined
  if (state?.dismissedAt) {
    const dismissedMs = Date.parse(state.dismissedAt)
    if (!Number.isNaN(dismissedMs) && nowMs - dismissedMs < GUIDE_NOTICE_SNOOZE_MS) return undefined
  }
  return state?.kind ?? 'update'
}

/** True when the user has not yet opened and read the current guide/release notice. */
export function hasUnreadGuideNotice(
  state: GuideNoticeState | undefined,
  version = GUIDE_NOTICE_VERSION
): boolean {
  return state?.readVersion !== version
}

export function markGuideRead(state: GuideNoticeState | undefined, version = GUIDE_NOTICE_VERSION): GuideNoticeState {
  return {
    ...(state?.kind ? { kind: state.kind } : {}),
    readVersion: version
  }
}

export function dismissGuideBanner(state: GuideNoticeState | undefined, now: Date): GuideNoticeState {
  return {
    ...(state?.kind ? { kind: state.kind } : {}),
    ...(state?.readVersion ? { readVersion: state.readVersion } : {}),
    dismissedAt: now.toISOString()
  }
}

export function nextNoticeOnInstalled(
  current: GuideNoticeState | undefined,
  reason: string,
  version = GUIDE_NOTICE_VERSION
): GuideNoticeState {
  if (reason === 'install') return { kind: 'install' }
  if (reason === 'update') {
    if (current?.readVersion === version) return current
    return { kind: 'update' }
  }
  return current ?? {}
}
