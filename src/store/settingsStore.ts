import { normalizeDrafts } from '../drafts'
import type { DraftMap } from '../drafts'
import { normalizeLocalePreference } from '../i18n'
import type { LocalePreference } from '../i18n'
import { GUIDE_NOTICE_KEY, normalizeGuideNotice } from '../onboardingModel'
import type { GuideNoticeState } from '../onboardingModel'
import { withLock } from './kv'
import type { Kv } from './kv'

export const LOCALE_KEY = 'webside:locale'
export const DRAFTS_KEY = 'webside:drafts'
export const LAST_EXPORT_KEY = 'webside:last-export'
const DATA_LOCK_NAME = 'webside:data'

export type LastExport = { at: string; memoCount: number }

export async function loadLocale(kv: Kv): Promise<LocalePreference> {
  return normalizeLocalePreference((await kv.get([LOCALE_KEY]))[LOCALE_KEY])
}

export async function saveLocale(kv: Kv, preference: LocalePreference): Promise<void> {
  await kv.set({ [LOCALE_KEY]: normalizeLocalePreference(preference) })
}

/** Same stored shape as before: `{ version: 1, drafts: { [normalizedUrl]: { text, updatedAt } } }`. */
export async function loadDrafts(kv: Kv): Promise<DraftMap> {
  const raw = (await kv.get([DRAFTS_KEY]))[DRAFTS_KEY] as { drafts?: unknown } | null | undefined
  return normalizeDrafts(raw?.drafts)
}

/** Read-modify-write under a lock, so surfaces do not overwrite each other's drafts. */
export async function updateDrafts(kv: Kv, updater: (current: DraftMap) => DraftMap): Promise<DraftMap> {
  return await withLock(DATA_LOCK_NAME, async () => {
    const current = await loadDrafts(kv)
    const next = updater(current)
    if (next === current) return current
    await kv.set({ [DRAFTS_KEY]: { version: 1, drafts: next } })
    return next
  })
}

export async function loadLastExport(kv: Kv): Promise<LastExport | undefined> {
  const value = (await kv.get([LAST_EXPORT_KEY]))[LAST_EXPORT_KEY] as Partial<LastExport> | null | undefined
  if (typeof value?.at !== 'string' || typeof value.memoCount !== 'number' || !Number.isFinite(value.memoCount)) return undefined
  return { at: value.at, memoCount: value.memoCount }
}

export async function saveLastExport(kv: Kv, lastExport: LastExport): Promise<void> {
  await kv.set({ [LAST_EXPORT_KEY]: lastExport })
}

export async function loadGuideNotice(kv: Kv): Promise<GuideNoticeState> {
  return normalizeGuideNotice((await kv.get([GUIDE_NOTICE_KEY]))[GUIDE_NOTICE_KEY])
}

export async function saveGuideNotice(kv: Kv, notice: GuideNoticeState): Promise<void> {
  await kv.set({ [GUIDE_NOTICE_KEY]: normalizeGuideNotice(notice) })
}
