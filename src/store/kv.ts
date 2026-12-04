export type KvChanges = Record<string, { oldValue?: unknown; newValue?: unknown }>

/** The few storage operations the local data layer needs, so tests can use memory instead of Chrome. */
export type Kv = {
  get(keys: string[]): Promise<Record<string, unknown>>
  /** Every stored key, like `chrome.storage.local.get(null)`. */
  getAll(): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
  remove(keys: string[]): Promise<void>
  subscribe(cb: (changes: KvChanges) => void): () => void
}

/** A write was rejected by the browser (quota exceeded, storage unavailable). Nothing was saved. */
export class StorageWriteError extends Error {
  constructor(cause?: unknown) {
    super('Extension storage write failed.', { cause })
    this.name = 'StorageWriteError'
  }
}

export class StorageReadError extends Error {
  constructor(cause?: unknown) {
    super('Extension storage read failed.', { cause })
    this.name = 'StorageReadError'
  }
}

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local)
}

function lastError(): unknown {
  return chrome.runtime?.lastError
}

function callChrome<T>(call: (done: (value: T) => void) => void, wrap: (cause: unknown) => Error): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    try {
      call((value) => {
        const error = lastError()
        if (error) reject(wrap(error))
        else resolve(value)
      })
    } catch (error) {
      reject(wrap(error))
    }
  })
}

function parseStored(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

function localStorageKv(): Kv {
  const store = window.localStorage
  const readAll = (keys: string[]) => {
    const values: Record<string, unknown> = {}
    for (const key of keys) {
      const raw = store.getItem(key)
      if (raw !== null) values[key] = parseStored(raw)
    }
    return values
  }
  const guarded = <T>(action: () => T, wrap: (cause: unknown) => Error): Promise<T> => {
    try {
      return Promise.resolve(action())
    } catch (error) {
      return Promise.reject(wrap(error))
    }
  }
  return {
    get: (keys) => guarded(() => readAll(keys), (cause) => new StorageReadError(cause)),
    getAll: () => guarded(() => readAll(Array.from({ length: store.length }, (_, index) => store.key(index)).filter((key): key is string => key !== null)), (cause) => new StorageReadError(cause)),
    set: (items) => guarded(() => { for (const [key, value] of Object.entries(items)) store.setItem(key, JSON.stringify(value)) }, (cause) => new StorageWriteError(cause)),
    remove: (keys) => guarded(() => { for (const key of keys) store.removeItem(key) }, (cause) => new StorageWriteError(cause)),
    subscribe: (cb) => {
      const handle = (event: StorageEvent) => {
        if (event.key === null) return
        cb({ [event.key]: {
          ...(event.oldValue !== null ? { oldValue: parseStored(event.oldValue) } : {}),
          ...(event.newValue !== null ? { newValue: parseStored(event.newValue) } : {})
        } })
      }
      window.addEventListener('storage', handle)
      return () => window.removeEventListener('storage', handle)
    }
  }
}

/** `chrome.storage.local`; falls back to `window.localStorage` (JSON values) where the extension API is missing, e.g. under `vite dev`. */
export function chromeKv(): Kv {
  if (!hasChromeStorage()) {
    if (typeof window === 'undefined') throw new StorageReadError('No extension storage and no window.localStorage.')
    return localStorageKv()
  }
  const area = chrome.storage.local
  return {
    get: (keys) => callChrome<Record<string, unknown>>((done) => area.get(keys, done), (cause) => new StorageReadError(cause)),
    getAll: () => callChrome<Record<string, unknown>>((done) => area.get(null, done), (cause) => new StorageReadError(cause)),
    set: (items) => callChrome<void>((done) => area.set(items, () => done()), (cause) => new StorageWriteError(cause)),
    remove: (keys) => callChrome<void>((done) => area.remove(keys, () => done()), (cause) => new StorageWriteError(cause)),
    subscribe: (cb) => {
      const handle = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
        if (areaName === 'local') cb(changes)
      }
      chrome.storage.onChanged.addListener(handle)
      return () => chrome.storage.onChanged.removeListener(handle)
    }
  }
}

/** In-memory Kv for tests. Values are cloned on the way in and out, like real storage. */
export function memoryKv(initial: Record<string, unknown> = {}): Kv {
  const data = new Map<string, unknown>(Object.entries(initial).map(([key, value]) => [key, structuredClone(value)]))
  const listeners = new Set<(changes: KvChanges) => void>()
  const emit = (changes: KvChanges) => {
    if (Object.keys(changes).length === 0) return
    for (const listener of [...listeners]) listener(changes)
  }
  return {
    get: async (keys) => Object.fromEntries(keys.filter((key) => data.has(key)).map((key) => [key, structuredClone(data.get(key))])),
    getAll: async () => Object.fromEntries([...data].map(([key, value]) => [key, structuredClone(value)])),
    set: async (items) => {
      const changes: KvChanges = {}
      for (const [key, value] of Object.entries(items)) {
        const stored = structuredClone(value)
        changes[key] = { ...(data.has(key) ? { oldValue: data.get(key) } : {}), newValue: stored }
        data.set(key, stored)
      }
      emit(changes)
    },
    remove: async (keys) => {
      const changes: KvChanges = {}
      for (const key of keys) {
        if (!data.has(key)) continue
        changes[key] = { oldValue: data.get(key) }
        data.delete(key)
      }
      emit(changes)
    },
    subscribe: (cb) => {
      listeners.add(cb)
      return () => { listeners.delete(cb) }
    }
  }
}

const inProcessQueues = new Map<string, Promise<unknown>>()

/**
 * Serializes read-modify-write cycles. The side panel and the service worker
 * share one origin, so a Web Lock keeps one from overwriting the other; without
 * Web Locks, calls in this process still run one after another.
 */
export async function withLock<T>(name: string, action: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return await navigator.locks.request(name, action) as T
  }
  const run = (inProcessQueues.get(name) ?? Promise.resolve()).then(action, action)
  inProcessQueues.set(name, run.catch(() => {}))
  return await run
}
