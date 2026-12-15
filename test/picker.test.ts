import { describe, expect, it } from 'vitest'
import { memoMatches } from '../src/allNotesModel'
import { createI18n } from '../src/i18n'
import { captureInfo, cropBox, formatCaptureForClipboard, pastedImageFromClipboard, pickTitle } from '../src/picker/picker'
import type { MemoCapture, Pick, PickedElement } from '../src/picker/types'
import { orphanImageIds, PREVIEW_IMAGE_ID } from '../src/store/imageStore'
import { hasQuote, isPageMemo, pickMemo } from '../src/store/memoStore'
import { formatPageNotesForClipboard } from '../src/thoughtExport'
import type { PageMemo } from '../src/types'

const viewport = { width: 1000, height: 600 }
const { t } = createI18n('en')
const ko = createI18n('ko').t

const card: PickedElement = {
  tag: 'a',
  role: 'link',
  name: 'Wireless earbuds',
  text: 'Wireless earbuds $89',
  testId: 'product-card',
  selector: 'main > ul > li:nth-of-type(2) > a',
  selectorMatches: 1,
  landmarks: ['main'],
  headings: ['Shop', 'Recommended']
}
const elementPick: Pick = { kind: 'element', rect: { x: 12, y: 40, width: 320, height: 180 }, viewport, element: card }

describe('cropBox', () => {
  it('scales CSS pixels to the device pixels of the capture', () => {
    expect(cropBox({ x: 100, y: 50, width: 200, height: 100 }, viewport, 2000, 1200)).toEqual({ sx: 200, sy: 100, sw: 400, sh: 200 })
  })

  it('keeps only the part on screen', () => {
    expect(cropBox({ x: -50, y: 500, width: 200, height: 300 }, viewport, 1000, 600)).toEqual({ sx: 0, sy: 500, sw: 150, sh: 100 })
  })

  it('gives nothing for an area entirely off screen', () => {
    expect(cropBox({ x: 0, y: 700, width: 100, height: 100 }, viewport, 1000, 600)).toBeUndefined()
  })
})

describe('pickTitle', () => {
  it('names an element by its own words, then what kind of thing it is', () => {
    expect(pickTitle(elementPick, ko)).toBe('‘Wireless earbuds’ 링크')
  })

  it('falls back to its text, cut short, when it has no name', () => {
    const main: Pick = { ...elementPick, element: { ...card, tag: 'main', role: 'main', name: undefined, text: 'A very long body of text that goes on and on past the limit' } }
    expect(pickTitle(main, t)).toBe('‘A very long body of text that goes on a…’ main content')
  })

  it('names a region by the heading above it', () => {
    expect(pickTitle({ kind: 'region', rect: elementPick.rect, viewport, headings: ['Shop', 'Recommended'] }, ko)).toBe('‘Recommended’ 아래 영역')
    expect(pickTitle({ kind: 'region', rect: elementPick.rect, viewport, headings: [] }, ko)).toBe('페이지 일부 영역')
  })
})

describe('formatCaptureForClipboard', () => {
  const page = { title: 'Shop', url: 'https://example.com/shop' }

  it('gives the title, where it sits, and how a developer finds it again', () => {
    expect(formatCaptureForClipboard(captureInfo(elementPick, t), page, t).split('\n')).toEqual([
      '[Element] ‘Wireless earbuds’ link',
      'Page: Shop — https://example.com/shop',
      'Within: Shop › Recommended',
      'Text: Wireless earbuds $89',
      'Selector: `main > ul > li:nth-of-type(2) > a` (1 matching)',
      'Landmarks: main',
      'data-testid: product-card',
      'Size 320×180 · at x 12, y 40 of a 1000×600 screen'
    ])
  })
})

describe('a memo with a capture', () => {
  const capture: MemoCapture = {
    ...captureInfo(elementPick, t),
    imageId: 'img-1',
    image: { type: 'image/webp', width: 640, height: 360, bytes: 20_000 }
  }
  const memo: PageMemo = { id: 'm1', url: 'https://example.com/shop', note: 'Price shown large', selectedText: '$89', capture, createdAt: '2026-12-07T05:00:00.000Z' }

  it('is stored and exported with its capture', () => {
    expect(isPageMemo(memo)).toBe(true)
    expect(pickMemo(memo).capture).toEqual(capture)
    expect(isPageMemo({ ...memo, capture: { ...capture, imageId: '' } })).toBe(false)
  })

  it('is found by the title and text of what was picked', () => {
    expect(memoMatches(memo, 'earbuds')).toBe(true)
    expect(memoMatches(memo, '$89')).toBe(true)
  })

  it('copies as text with the image named on a quote line before the quoted text', () => {
    const text = formatPageNotesForClipboard([memo], { url: memo.url }, 'en', { timeZone: 'UTC', now: new Date('2026-12-07T00:00:00Z') })
    expect(text).toContain('> [Image] ‘Wireless earbuds’ link\n> $89\nPrice shown large')
  })

  it('accepts a pasted image capture without rect or viewport', () => {
    const pasted: MemoCapture = {
      kind: 'pasted',
      title: 'Pasted image',
      headings: [],
      imageId: 'img-paste-1',
      image: { type: 'image/webp', width: 960, height: 540, bytes: 12_000 }
    }
    const pastedMemo: PageMemo = { id: 'm2', url: 'https://example.com/shop', note: '', capture: pasted, createdAt: '2026-12-13T11:00:00.000Z' }
    expect(isPageMemo(pastedMemo)).toBe(true)
    expect(hasQuote(pastedMemo)).toBe(true)
    expect(pickMemo(pastedMemo).capture).toEqual(pasted)
    expect(formatCaptureForClipboard({ kind: 'pasted', title: 'Pasted image', headings: [] }, { title: 'Shop', url: 'https://example.com/shop' }, t)).toBe(
      '[Image] Pasted image\nPage: Shop — https://example.com/shop'
    )
  })
})

describe('pastedImageFromClipboard', () => {
  it('picks the first image file from clipboard items and ignores non-image items', () => {
    const png = new File(['abc'], 'shot.png', { type: 'image/png' })
    const data = {
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => png }
      ] as unknown as DataTransferItemList,
      files: [] as unknown as FileList
    }
    expect(pastedImageFromClipboard(data)).toBe(png)
    expect(pastedImageFromClipboard({ items: [data.items[0]!] as unknown as DataTransferItemList, files: [] as unknown as FileList })).toBeUndefined()
  })
})

describe('orphanImageIds', () => {
  it('drops images no memo points to, never the unsaved preview', () => {
    expect(orphanImageIds(['a', 'b', PREVIEW_IMAGE_ID, 'c'], ['b'])).toEqual(['a', 'c'])
  })
})
