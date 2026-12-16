/**
 * Images of picked areas, kept in IndexedDB rather than chrome.storage.local:
 * blobs stay binary (no base64), and listing or watching memos never reads
 * them. The extension's pages and its service worker share this database.
 */
const DB_NAME = 'webside-images'
const DB_VERSION = 1
const STORE = 'images'

/** The pick shown in the panel but not saved yet, so the viewer tab can show it too. */
export const PREVIEW_IMAGE_ID = 'preview'

/** Preview image store id for index `index` (0 stays `'preview'` for single-image compatibility). */
export function previewImageId(index: number): string {
  return index === 0 ? PREVIEW_IMAGE_ID : `${PREVIEW_IMAGE_ID}-${index}`
}

export type StoredImage = { id: string; blob: Blob; createdAt: string }

function request<T>(call: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    call.onsuccess = () => resolve(call.result)
    call.onerror = () => reject(call.error ?? new Error('IndexedDB request failed'))
  })
}

let opening: Promise<IDBDatabase> | undefined

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION)
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE, { keyPath: 'id' }) }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => {
      opening = undefined
      reject(open.error ?? new Error('IndexedDB open failed'))
    }
  })
  return opening
}

async function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return (await database()).transaction(STORE, mode).objectStore(STORE)
}

export async function putImage(image: StoredImage): Promise<void> {
  await request((await store('readwrite')).put(image))
}

export async function getImage(id: string): Promise<StoredImage | undefined> {
  return await request((await store('readonly')).get(id)) as StoredImage | undefined
}

export async function listImageIds(): Promise<string[]> {
  return (await request((await store('readonly')).getAllKeys())).map(String)
}

export async function deleteImages(ids: string[]): Promise<void> {
  if (ids.length === 0) return
  const images = await store('readwrite')
  await Promise.all(ids.map((id) => request(images.delete(id))))
}

/**
 * Images no memo points to: left by deleted memos (kept until now so a delete
 * could be undone) or by a save that failed after the image was written.
 */
export function orphanImageIds(imageIds: string[], referenced: Iterable<string>): string[] {
  const keep = new Set([...referenced, PREVIEW_IMAGE_ID])
  return imageIds.filter((id) => !keep.has(id) && !id.startsWith(`${PREVIEW_IMAGE_ID}-`))
}
