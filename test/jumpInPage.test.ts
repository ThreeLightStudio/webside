import { afterEach, describe, expect, it, vi } from 'vitest'
import { jumpInPage } from '../src/jumpInPage'
import { SPOT_HIGHLIGHT } from '../src/memoSpot'

type FakeElement = {
  textContent: string
  getBoundingClientRect: () => { top: number; width: number; height: number }
  getClientRects: () => Array<{ top: number }>
}

function fakeElement(top: number, textContent: string, visible = true): FakeElement {
  return {
    textContent,
    getBoundingClientRect: () => ({ top, width: visible ? 120 : 0, height: visible ? 40 : 0 }),
    getClientRects: () => (visible ? [{ top }] : [])
  }
}

function stubDom(elementsBySelector: Record<string, FakeElement[]>, options: { scrollY?: number; innerHeight?: number; scrollHeight?: number } = {}) {
  const scrolledTo: number[] = []
  const scrollY = options.scrollY ?? 0
  const innerHeight = options.innerHeight ?? 900
  const scrollHeight = options.scrollHeight ?? 3000

  vi.stubGlobal('window', {
    scrollY,
    innerHeight,
    matchMedia: () => ({ matches: true }),
    scrollTo: ({ top }: { top: number }) => { scrolledTo.push(top) }
  })
  vi.stubGlobal('NodeFilter', { SHOW_TEXT: 4 })
  vi.stubGlobal('document', {
    body: {},
    documentElement: { scrollHeight },
    scrollingElement: { scrollHeight },
    createTreeWalker: () => ({ nextNode: () => null }),
    querySelectorAll: (selector: string) => {
      if (selector === ':::invalid') throw new SyntaxError('invalid selector')
      return elementsBySelector[selector] ?? []
    }
  })

  return { scrolledTo }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('jumpInPage picked element lookup', () => {
  it('scrolls to a matched picked element ahead of the saved scroll ratio', () => {
    const { scrolledTo } = stubDom({ '#card': [fakeElement(1800, 'Pricing')] })
    const outcome = jumpInPage({
      selector: '#card',
      elementText: 'Pricing',
      scrollY: 100,
      pageHeight: 3000,
      viewportHeight: 900
    }, SPOT_HIGHLIGHT)

    expect(outcome).toEqual({ reached: 'near', quoteMissing: false })
    // 1800 - 900 / 3 = 1500
    expect(scrolledTo).toEqual([1500])
  })

  it('disambiguates repeated selector matches by visible text and ignores hidden matches', () => {
    const { scrolledTo } = stubDom({
      '.item': [
        fakeElement(400, 'Target item', false),
        fakeElement(600, 'Other item', true),
        fakeElement(2100, 'Target item', true)
      ]
    })
    const outcome = jumpInPage({ selector: '.item', elementText: 'Target item' }, SPOT_HIGHLIGHT)

    expect(outcome).toEqual({ reached: 'near', quoteMissing: false })
    expect(scrolledTo).toEqual([1800])
  })

  it('falls back to the saved scroll ratio when the picked selector is gone or invalid', () => {
    const { scrolledTo } = stubDom({})
    const outcome = jumpInPage({
      selector: ':::invalid',
      scrollY: 1050,
      pageHeight: 3000,
      viewportHeight: 900
    }, SPOT_HIGHLIGHT)

    expect(outcome).toEqual({ reached: 'near', quoteMissing: false })
    expect(scrolledTo).toEqual([1050])
  })
})
