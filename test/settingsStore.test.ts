import { describe, expect, it } from 'vitest'
import { setDraft } from '../src/drafts'
import { memoryKv } from '../src/store/kv'
import { loadDrafts, loadLastExport, loadLocale, saveLastExport, saveLocale, updateDrafts } from '../src/store/settingsStore'

describe('settings store', () => {
  it('defaults the locale to auto and ignores junk', async () => {
    expect(await loadLocale(memoryKv())).toBe('auto')
    expect(await loadLocale(memoryKv({ 'webside:locale': 'fr' }))).toBe('auto')
    const kv = memoryKv()
    await saveLocale(kv, 'ko')
    expect(await loadLocale(kv)).toBe('ko')
  })

  it('keeps drafts in the stored shape and skips writes when nothing changed', async () => {
    const kv = memoryKv()
    const now = Date.UTC(2026, 11, 2)
    await updateDrafts(kv, (current) => setDraft(current, 'https://example.com/a', 'half a thought', now))
    expect((await kv.get(['webside:drafts']))['webside:drafts']).toEqual({ version: 1, drafts: { 'https://example.com/a': { text: 'half a thought', updatedAt: now } } })
    expect(Object.keys(await loadDrafts(kv))).toEqual(['https://example.com/a'])
    let writes = 0
    kv.subscribe(() => { writes += 1 })
    await updateDrafts(kv, (current) => current)
    expect(writes).toBe(0)
  })

  it('round-trips the last export and rejects malformed values', async () => {
    const kv = memoryKv()
    expect(await loadLastExport(kv)).toBeUndefined()
    await saveLastExport(kv, { at: '2026-12-01T00:00:00.000Z', memoCount: 4 })
    expect(await loadLastExport(kv)).toEqual({ at: '2026-12-01T00:00:00.000Z', memoCount: 4 })
    expect(await loadLastExport(memoryKv({ 'webside:last-export': { at: 5 } }))).toBeUndefined()
  })
})
