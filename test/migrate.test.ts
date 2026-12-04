import { describe, expect, it } from 'vitest'
import { memoryKv } from '../src/store/kv'
import type { Kv } from '../src/store/kv'
import { getMemo, listMemos } from '../src/store/memoStore'
import { ensureMigrated, SCHEMA_KEY } from '../src/store/migrate'
import type { PageMemo } from '../src/types'

type LegacyMemory = {
  id: string
  projectId: string
  url: string
  domain: string
  note: string
  surface: string
  createdAt: string
  captureId?: string
  title?: string
  selectedText?: string
  mediaTimeSeconds?: number
}

function legacyMemory(id: string, overrides: Partial<LegacyMemory> = {}): LegacyMemory {
  return {
    id,
    projectId: 'project-mapbridge',
    url: 'https://example.com/article',
    domain: 'example.com',
    surface: 'Admin',
    note: `note ${id}`,
    createdAt: '2026-08-14T00:00:00.000Z',
    ...overrides
  }
}

function legacyOutboxItem(memoryId: string, captureId: string, title?: string) {
  return {
    memoryId,
    capture: {
      id: captureId,
      recordedAt: '2026-08-14T00:00:00.000Z',
      data: { kind: 'capture', content: `note ${memoryId}`, source: { client: 'chrome' }, context: { browser: { url: 'https://example.com/article', ...(title ? { title } : {}) } } }
    },
    createdAt: '2026-08-14T00:00:00.000Z',
    lastError: 'Failed to fetch'
  }
}

/** What a real v3 installation holds: demo seed rows plus the user's own memos and queue. */
function versionThreeData() {
  return {
    schemaVersion: 3 as const,
    activeProjectId: 'project-mapbridge',
    projects: [],
    sessions: [],
    memories: [
      legacyMemory('memory-new', { captureId: '01983f0d-7b32-7b4d-8d5b-8ff24c3b1003', title: 'Video', selectedText: '인용', mediaTimeSeconds: 754, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=754s' }),
      legacyMemory('memory-queued'),
      legacyMemory('memory-sent', { createdAt: '2026-08-10T00:00:00.000Z' }),
      legacyMemory('memory-stripe-beta', { note: 'Use one-time beta license wording.' }),
      legacyMemory('memory-stripe-launch', { note: 'Checkout URL goes in launch checklist.' })
    ],
    license: { plan: 'free' },
    sync: {
      mode: 'cloudflare' as const,
      endpointUrl: 'https://configured.example.workers.dev',
      outbox: [legacyOutboxItem('memory-queued', '01983f0d-7b32-7b4d-8d5b-8ff24c3b1002', 'Article title')],
      developerMode: true
    }
  }
}

function v4Data(memos: unknown[]) {
  return { schemaVersion: 4, memos, sync: { mode: 'local', endpointUrl: '', brainEndpointUrl: 'http://127.0.0.1:17002', outbox: [], developerMode: false } }
}

const MEMO_A: PageMemo = { id: 'a', url: 'https://example.com/a', note: 'first', createdAt: '2026-11-01T00:00:00.000Z' }
const MEMO_B: PageMemo = { id: 'b', url: 'https://example.com/b', title: 'B', note: 'second', createdAt: '2026-11-02T00:00:00.000Z', mediaTimeSeconds: 5 }

describe('ensureMigrated', () => {
  it('copies v4 memos to one key each, plus locale and drafts, and sets the marker', async () => {
    const drafts = { version: 1, drafts: { 'https://example.com/a': { text: 'x', updatedAt: 1 } } }
    const kv = memoryKv({ 'contextShelf:v1': v4Data([MEMO_A, MEMO_B, { id: 'junk' }]), 'contextShelf:locale-preference:v1': 'ko', 'contextShelf:drafts:v1': drafts })

    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 2 })

    expect((await listMemos(kv)).map((memo) => memo.id)).toEqual(['b', 'a'])
    const values = await kv.getAll()
    expect(values['webside:locale']).toBe('ko')
    expect(values['webside:drafts']).toEqual(drafts)
    expect(values[SCHEMA_KEY]).toBe(1)
  })

  it('converts legacy v1–v3 data: keeps user memos, drops demo rows, recovers capture ids and titles', async () => {
    const kv = memoryKv({ 'contextShelf:v1': versionThreeData() })

    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 3 })

    expect(await listMemos(kv)).toEqual([
      { id: '01983f0d-7b32-7b4d-8d5b-8ff24c3b1003', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=754s', title: 'Video', note: 'note memory-new', selectedText: '인용', mediaTimeSeconds: 754, createdAt: '2026-08-14T00:00:00.000Z' },
      { id: '01983f0d-7b32-7b4d-8d5b-8ff24c3b1002', url: 'https://example.com/article', title: 'Article title', note: 'note memory-queued', createdAt: '2026-08-14T00:00:00.000Z' },
      { id: 'memory-sent', url: 'https://example.com/article', note: 'note memory-sent', createdAt: '2026-08-10T00:00:00.000Z' }
    ])
  })

  it('migrates v1 data with no memos', async () => {
    const kv = memoryKv({ 'contextShelf:v1': { schemaVersion: 1, projects: [], sessions: [], memories: [], license: { plan: 'free' } } })
    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 0 })
  })

  it('reads old data that was stored as a JSON string', async () => {
    const kv = memoryKv({ 'contextShelf:v1': JSON.stringify(v4Data([MEMO_A])) })
    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 1 })
    expect(await getMemo(kv, 'a')).toEqual(MEMO_A)
  })

  it('does nothing on a second run, even if old data changed', async () => {
    const kv = memoryKv({ 'contextShelf:v1': v4Data([MEMO_A]) })
    await ensureMigrated(kv)
    await kv.set({ 'contextShelf:v1': v4Data([MEMO_A, MEMO_B]) })
    expect(await ensureMigrated(kv)).toEqual({ migrated: false, memoCount: 0 })
    expect(await listMemos(kv)).toHaveLength(1)
  })

  it('does not overwrite a memo or setting the new store already has', async () => {
    const edited = { ...MEMO_A, note: 'edited since', updatedAt: '2026-11-03T00:00:00.000Z' }
    const kv = memoryKv({
      'contextShelf:v1': v4Data([MEMO_A, MEMO_B]),
      'webside:memo:a': edited,
      'contextShelf:locale-preference:v1': 'ko',
      'webside:locale': 'en'
    })
    await ensureMigrated(kv)
    expect(await getMemo(kv, 'a')).toEqual(edited)
    expect(await getMemo(kv, 'b')).toEqual(MEMO_B)
    expect((await kv.get(['webside:locale']))['webside:locale']).toBe('en')
  })

  it('never changes or deletes any contextShelf key, tokens included', async () => {
    const initial = {
      'contextShelf:v1': v4Data([MEMO_A]),
      'contextShelf:api-token:v1': 'ctx_preserved',
      'contextShelf:brain-api-token:v1': 'brain_preserved',
      'contextShelf:locale-preference:v1': 'en',
      'contextShelf:drafts:v1': { version: 1, drafts: {} },
      'contextShelf:legacy-backup:v3': versionThreeData()
    }
    const kv = memoryKv(initial)
    const changed: string[] = []
    kv.subscribe((changes) => changed.push(...Object.keys(changes)))
    await ensureMigrated(kv)
    expect(changed.filter((key) => key.startsWith('contextShelf:'))).toEqual([])
    const values = await kv.getAll()
    for (const [key, value] of Object.entries(initial)) expect(values[key]).toEqual(value)
  })

  it('on an empty install only sets the marker', async () => {
    const kv = memoryKv()
    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 0 })
    expect(await kv.getAll()).toEqual({ [SCHEMA_KEY]: 1 })
  })

  it('recovers from a run that died before the marker by running again', async () => {
    const kv = memoryKv({ 'contextShelf:v1': v4Data([MEMO_A, MEMO_B]), 'contextShelf:locale-preference:v1': 'ko' })
    let failMarker = true
    const flaky: Kv = {
      ...kv,
      set: async (items) => {
        if (failMarker && SCHEMA_KEY in items) throw new Error('worker killed')
        await kv.set(items)
      }
    }
    await expect(ensureMigrated(flaky)).rejects.toThrow('worker killed')
    expect((await kv.getAll())[SCHEMA_KEY]).toBeUndefined()
    expect(await listMemos(kv)).toHaveLength(2)

    failMarker = false
    expect(await ensureMigrated(kv)).toEqual({ migrated: true, memoCount: 2 })
    expect(await listMemos(kv)).toHaveLength(2)
    expect((await kv.getAll())[SCHEMA_KEY]).toBe(1)
  })

  it('migrates once when two surfaces start at the same time', async () => {
    const kv = memoryKv({ 'contextShelf:v1': v4Data([MEMO_A]) })
    const results = await Promise.all([ensureMigrated(kv), ensureMigrated(kv)])
    expect(results.filter((result) => result.migrated)).toHaveLength(1)
    expect(await listMemos(kv)).toEqual([MEMO_A])
  })
})
