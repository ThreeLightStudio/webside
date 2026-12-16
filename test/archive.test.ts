import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { captureImageIds } from '../src/picker/types'
import type { MemoCapture } from '../src/picker/types'
import { archiveImagePath, buildArchive, parseArchive } from '../src/store/exportImport'
import { orphanImageIds, previewImageId } from '../src/store/imageStore'
import { createZip, readZip } from '../src/store/zip'
import type { PageMemo } from '../src/types'

const NOW = new Date('2026-12-07T09:00:00.000Z')

function capture(imageId: string): MemoCapture {
  return {
    kind: 'element',
    imageId,
    title: '‘Earbuds’ link',
    headings: ['Shop'],
    rect: { x: 0, y: 0, width: 10, height: 10 },
    viewport: { width: 100, height: 100 },
    image: { type: 'image/webp', width: 20, height: 20, bytes: 4 }
  }
}

const memos: PageMemo[] = [
  { id: 'a', url: 'https://example.com', note: 'plain', createdAt: '2026-12-01T00:00:00.000Z' },
  { id: 'b', url: 'https://example.com', note: '', capture: capture('img-b'), createdAt: '2026-12-02T00:00:00.000Z' },
  { id: 'c', url: 'https://example.com', note: 'image gone', capture: capture('img-c'), createdAt: '2026-12-03T00:00:00.000Z' }
]

const images: Record<string, Blob> = { 'img-b': new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }) }

describe('export archive', () => {
  it('round-trips memos and the images they point to; a lost image is left out', async () => {
    const archive = await buildArchive(memos, NOW, async (id) => images[id])
    const parsed = await parseArchive(await archive.arrayBuffer())
    if (!parsed.ok) throw new Error(parsed.reason)
    expect(parsed.memos.map((memo) => memo.id)).toEqual(['a', 'b', 'c'])
    expect(parsed.memos[1]?.capture).toEqual(capture('img-b'))
    expect([...parsed.images.keys()]).toEqual(['img-b'])
    expect(new Uint8Array(await parsed.images.get('img-b')!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]))
    expect(parsed.images.get('img-b')?.type).toBe('image/webp')
  })

  it('holds only memos.json when no memo has a picked area', async () => {
    const plain = memos.filter((memo) => !memo.capture)
    const archive = await buildArchive(plain, NOW, async () => { throw new Error('no image should be read') })
    const files = await readZip(await archive.arrayBuffer())
    expect([...files.keys()]).toEqual(['memos.json'])
    const parsed = await parseArchive(await archive.arrayBuffer())
    expect(parsed).toMatchObject({ ok: true, memos: plain })
  })

  it('is a ZIP other tools open, with images at images/<id>.webp', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'webside-archive-'))
    const file = join(dir, 'export.zip')
    writeFileSync(file, new Uint8Array(await (await buildArchive(memos, NOW, async (id) => images[id])).arrayBuffer()))
    const listing = execFileSync('unzip', ['-l', file], { encoding: 'utf8' })
    expect(listing).toContain('memos.json')
    expect(listing).toContain(archiveImagePath(capture('img-b')))
    expect(execFileSync('unzip', ['-t', file], { encoding: 'utf8' })).toContain('No errors detected')
  })

  it('reads an archive packed again with compression', async () => {
    const data = new TextEncoder().encode('hello hello hello')
    const stored = new Uint8Array(await createZip([{ name: 'a.txt', data }], NOW).arrayBuffer())
    // Rewrite the one entry as deflated: method 8 and the compressed bytes, same CRC.
    const deflated = new Uint8Array(deflateRawSync(data))
    const view = new DataView(stored.buffer)
    const nameLength = view.getUint16(26, true)
    const header = stored.slice(0, 30 + nameLength)
    const rest = stored.slice(30 + nameLength + data.length)
    const repacked = new Uint8Array(header.length + deflated.length + rest.length)
    repacked.set(header, 0)
    repacked.set(deflated, header.length)
    repacked.set(rest, header.length + deflated.length)
    const out = new DataView(repacked.buffer)
    out.setUint16(8, 8, true)
    out.setUint32(18, deflated.length, true)
    const central = header.length + deflated.length
    out.setUint16(central + 10, 8, true)
    out.setUint32(central + 20, deflated.length, true)
    const end = repacked.length - 22
    out.setUint32(end + 16, central, true)
    expect(new TextDecoder().decode((await readZip(repacked.buffer)).get('a.txt'))).toBe('hello hello hello')
  })

  it('round-trips multi-page fullpage captures and protects all segment ids from orphan cleanup', async () => {
    const multiCapture: MemoCapture = {
      kind: 'fullpage',
      imageId: 'fp-1',
      title: 'Full page',
      headings: [],
      image: { type: 'image/webp', width: 1600, height: 2260, bytes: 4 },
      extraImages: [
        { imageId: 'fp-2', image: { type: 'image/webp', width: 1600, height: 2240, bytes: 4 } },
        { imageId: 'fp-3', image: { type: 'image/webp', width: 1600, height: 1400, bytes: 3 } }
      ]
    }
    const multiMemos: PageMemo[] = [
      { id: 'fp-memo', url: 'https://example.com/guide', note: 'saved', capture: multiCapture, createdAt: '2026-12-16T00:00:00.000Z' }
    ]
    const blobs: Record<string, Blob> = {
      'fp-1': new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/webp' }),
      'fp-2': new Blob([new Uint8Array([5, 6, 7, 8])], { type: 'image/webp' }),
      'fp-3': new Blob([new Uint8Array([9, 10, 11])], { type: 'image/webp' })
    }
    const archive = await buildArchive(multiMemos, NOW, async (id) => blobs[id])
    const parsed = await parseArchive(await archive.arrayBuffer())
    if (!parsed.ok) throw new Error(parsed.reason)
    expect(parsed.memos[0]?.capture).toEqual(multiCapture)
    expect([...parsed.images.keys()].sort()).toEqual(['fp-1', 'fp-2', 'fp-3'])
    expect(orphanImageIds(['fp-1', 'fp-2', 'fp-3', previewImageId(0), previewImageId(2), 'stale'], captureImageIds(multiCapture))).toEqual(['stale'])
  })

  it('refuses what is not an export archive', async () => {
    expect(await parseArchive(new TextEncoder().encode('not a zip').buffer)).toEqual({ ok: false, reason: 'wrong-format' })
    const noMemos = createZip([{ name: 'other.txt', data: new TextEncoder().encode('x') }], NOW)
    expect(await parseArchive(await noMemos.arrayBuffer())).toEqual({ ok: false, reason: 'wrong-format' })
    const damaged = new Uint8Array(await (await buildArchive(memos, NOW, async (id) => images[id])).arrayBuffer())
    damaged[40] = (damaged[40] ?? 0) ^ 0xff
    expect(await parseArchive(damaged.buffer)).toEqual({ ok: false, reason: 'wrong-format' })
  })
})
