import { afterEach, describe, expect, it, vi } from 'vitest'
import { openPage, readPageContext } from '../src/chromeApi'
import { SPOT_HIGHLIGHT } from '../src/memoSpot'
import type { MemoSpot } from '../src/memoSpot'

type UpdatedListener = (tabId: number, changeInfo: { status?: string }, tab: { id?: number; url?: string }) => void
type RemovedListener = (tabId: number) => void

function stubChrome(createdTab: { id?: number; status?: string }) {
  let updatedListener: UpdatedListener | undefined
  let removedListener: RemovedListener | undefined
  const executeScript = vi.fn().mockResolvedValue([{ result: { reached: 'near', quoteMissing: false } }])
  const create = vi.fn().mockResolvedValue(createdTab)

  vi.stubGlobal('chrome', {
    tabs: {
      create,
      onUpdated: {
        addListener: (fn: UpdatedListener) => { updatedListener = fn },
        removeListener: (fn: UpdatedListener) => { if (updatedListener === fn) updatedListener = undefined }
      },
      onRemoved: {
        addListener: (fn: RemovedListener) => { removedListener = fn },
        removeListener: (fn: RemovedListener) => { if (removedListener === fn) removedListener = undefined }
      }
    },
    scripting: { executeScript }
  })

  return {
    create,
    executeScript,
    emitUpdated: (tabId: number, status: string, url?: string) => updatedListener?.(tabId, { status }, { id: tabId, url }),
    emitRemoved: (tabId: number) => removedListener?.(tabId),
    hasListeners: () => updatedListener !== undefined || removedListener !== undefined
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const spot: MemoSpot = { anchorText: 'Section two', scrollY: 900, pageHeight: 3000, viewportHeight: 800 }

describe('openPage with a spot', () => {
  it('waits until the new tab finishes loading, then jumps to the spot and cleans up listeners', async () => {
    const chrome = stubChrome({ id: 42, status: 'loading' })
    expect(await openPage('https://example.com/article', spot)).toBe(true)
    expect(chrome.executeScript).not.toHaveBeenCalled()
    expect(chrome.hasListeners()).toBe(true)

    // Unrelated tab or loading status is ignored.
    chrome.emitUpdated(99, 'complete', 'https://example.com/article')
    chrome.emitUpdated(42, 'loading', 'https://example.com/article')
    expect(chrome.executeScript).not.toHaveBeenCalled()

    chrome.emitUpdated(42, 'complete', 'https://www.example.com/article?ref=1')
    expect(chrome.executeScript).toHaveBeenCalledTimes(1)
    expect(chrome.executeScript).toHaveBeenCalledWith(expect.objectContaining({
      target: { tabId: 42 },
      args: [spot, SPOT_HIGHLIGHT]
    }))
    expect(chrome.hasListeners()).toBe(false)
  })

  it('does not jump when the new tab redirected to a different site', async () => {
    const chrome = stubChrome({ id: 7, status: 'loading' })
    await openPage('https://example.com/private', spot)
    chrome.emitUpdated(7, 'complete', 'https://login.other.com/')
    expect(chrome.executeScript).not.toHaveBeenCalled()
    expect(chrome.hasListeners()).toBe(false)
  })

  it('cleans up listeners when the tab closes before loading completes', async () => {
    const chrome = stubChrome({ id: 8, status: 'loading' })
    await openPage('https://example.com/slow', spot)
    chrome.emitRemoved(8)
    expect(chrome.hasListeners()).toBe(false)
  })

  it('does not register listeners when no spot is given', async () => {
    const chrome = stubChrome({ id: 9, status: 'loading' })
    expect(await openPage('https://example.com/plain')).toBe(true)
    expect(chrome.hasListeners()).toBe(false)
  })
})

describe('readPageContext error classification', () => {
  it('marks Chrome-restricted pages as unavailable rather than blockable', async () => {
    vi.stubGlobal('chrome', {
      scripting: { executeScript: vi.fn().mockRejectedValue(new Error('The extensions gallery cannot be scripted.')) }
    })
    expect(await readPageContext(1, 'https://chromewebstore.google.com/detail/webside/abc')).toEqual({ unavailable: true })
    expect(await readPageContext(1, 'https://example.com/some-gallery')).toEqual({ unavailable: true })
  })

  it('marks normal pages without access as blocked', async () => {
    vi.stubGlobal('chrome', {
      scripting: { executeScript: vi.fn().mockRejectedValue(new Error('Cannot access contents of the page.')) }
    })
    expect(await readPageContext(1, 'https://example.com/article')).toEqual({ blocked: true })
  })
})
