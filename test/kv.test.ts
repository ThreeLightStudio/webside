import { afterEach, describe, expect, it, vi } from 'vitest'
import { chromeKv, memoryKv, StorageWriteError } from '../src/store/kv'

afterEach(() => vi.unstubAllGlobals())

describe('memoryKv', () => {
  it('reads back what was written, and getAll sees every key', async () => {
    const kv = memoryKv({ a: 1 })
    await kv.set({ b: { x: 2 } })
    expect(await kv.get(['a', 'missing'])).toEqual({ a: 1 })
    expect(await kv.getAll()).toEqual({ a: 1, b: { x: 2 } })
    await kv.remove(['a'])
    expect(await kv.getAll()).toEqual({ b: { x: 2 } })
  })

  it('does not alias stored objects', async () => {
    const kv = memoryKv()
    const value = { n: 1 }
    await kv.set({ k: value })
    value.n = 2
    expect(await kv.get(['k'])).toEqual({ k: { n: 1 } })
  })

  it('notifies subscribers on set and remove until they unsubscribe', async () => {
    const kv = memoryKv()
    const seen: unknown[] = []
    const stop = kv.subscribe((changes) => seen.push(changes))
    await kv.set({ k: 1 })
    await kv.set({ k: 2 })
    await kv.remove(['k'])
    await kv.remove(['k'])
    expect(seen).toEqual([{ k: { newValue: 1 } }, { k: { oldValue: 1, newValue: 2 } }, { k: { oldValue: 2 } }])
    stop()
    await kv.set({ k: 3 })
    expect(seen).toHaveLength(3)
  })
})

describe('chromeKv', () => {
  it('reads, writes and removes through chrome.storage.local', async () => {
    const values: Record<string, unknown> = { a: 1 }
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: (keys: string[] | null, cb: (items: Record<string, unknown>) => void) => cb(keys === null ? { ...values } : Object.fromEntries(keys.filter((key) => key in values).map((key) => [key, values[key]]))),
          set: (next: Record<string, unknown>, cb: () => void) => { Object.assign(values, next); cb() },
          remove: (keys: string[], cb: () => void) => { for (const key of keys) delete values[key]; cb() }
        }
      }
    })
    const kv = chromeKv()
    await kv.set({ b: 2 })
    expect(await kv.getAll()).toEqual({ a: 1, b: 2 })
    expect(await kv.get(['b'])).toEqual({ b: 2 })
    await kv.remove(['a'])
    expect(values).toEqual({ b: 2 })
  })

  it('turns a rejected write into StorageWriteError with the cause', async () => {
    const quota = { message: 'QUOTA_BYTES quota exceeded' }
    vi.stubGlobal('chrome', {
      runtime: { get lastError() { return quota } },
      storage: { local: { set: (_items: Record<string, unknown>, cb: () => void) => cb() } }
    })
    const error = await chromeKv().set({ k: 1 }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(StorageWriteError)
    expect((error as StorageWriteError).cause).toBe(quota)
  })

  it('forwards only local-area changes to subscribers', () => {
    let handler: ((changes: Record<string, chrome.storage.StorageChange>, area: string) => void) | undefined
    vi.stubGlobal('chrome', {
      storage: { local: {}, onChanged: { addListener: (fn: typeof handler) => { handler = fn }, removeListener: () => { handler = undefined } } }
    })
    const seen: unknown[] = []
    const stop = chromeKv().subscribe((changes) => seen.push(changes))
    handler?.({ k: { newValue: 1 } }, 'sync')
    handler?.({ k: { newValue: 2 } }, 'local')
    expect(seen).toEqual([{ k: { newValue: 2 } }])
    stop()
    expect(handler).toBeUndefined()
  })
})
