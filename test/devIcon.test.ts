import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyDevActionMark, isDevInstall } from '../src/devIcon'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('isDevInstall', () => {
  it('is true when manifest has no update_url (unpacked local install)', () => {
    expect(isDevInstall({})).toBe(true)
    expect(isDevInstall({ update_url: undefined })).toBe(true)
  })

  it('is false when manifest carries update_url (Chrome Web Store install) or is missing', () => {
    expect(isDevInstall({ update_url: 'https://clients2.google.com/service/update2/crx' })).toBe(false)
    expect(isDevInstall(undefined)).toBe(false)
  })
})

describe('applyDevActionMark', () => {
  it('sets the dev tooltip on unpacked installs and does nothing on store installs', () => {
    const setTitle = vi.fn().mockResolvedValue(undefined)
    const setIcon = vi.fn().mockResolvedValue(undefined)

    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({}) },
      action: { setTitle, setIcon }
    })
    applyDevActionMark()
    expect(setTitle).toHaveBeenCalledWith({ title: 'Webside (Dev)' })

    setTitle.mockClear()
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ update_url: 'https://clients2.google.com/service/update2/crx' }) },
      action: { setTitle, setIcon }
    })
    applyDevActionMark()
    expect(setTitle).not.toHaveBeenCalled()
    expect(setIcon).not.toHaveBeenCalled()
  })
})
