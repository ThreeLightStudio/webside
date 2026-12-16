import { describe, expect, it } from 'vitest'
import {
  A4_RATIO,
  captureDownloadSlug,
  computeA4SliceBounds,
  computeScrollSteps,
  computeTargetWidth,
  formatBytes,
  FULLPAGE_MAX_WIDTH,
  WEBP_SAFE_MAX_HEIGHT
} from '../src/picker/fullPageMath'

describe('computeTargetWidth', () => {
  it('preserves native DPR up to the 2048px cap', () => {
    expect(computeTargetWidth(900, 2)).toBe(1800)
    expect(computeTargetWidth(1440, 2)).toBe(FULLPAGE_MAX_WIDTH)
    expect(computeTargetWidth(1280, 1)).toBe(1280)
  })

  it('never shrinks below 1x CSS pixel width on very wide viewports', () => {
    expect(computeTargetWidth(2560, 1)).toBe(2560)
    expect(computeTargetWidth(2560, 2)).toBe(2560)
  })
})

describe('computeScrollSteps', () => {
  it('returns [0] when the page fits in one viewport', () => {
    expect(computeScrollSteps(700, 900)).toEqual([0])
    expect(computeScrollSteps(900, 900)).toEqual([0])
  })

  it('steps by viewport height and lands cleanly on the bottom', () => {
    expect(computeScrollSteps(2500, 900)).toEqual([0, 900, 1600])
    expect(computeScrollSteps(1800, 900)).toEqual([0, 900])
  })

  it('respects maxCssHeight and maxSteps safety ceilings', () => {
    const steps = computeScrollSteps(100_000, 1000, 5000, 10)
    expect(steps).toEqual([0, 1000, 2000, 3000, 4000])
    expect(computeScrollSteps(100_000, 1000, 40_000, 4)).toHaveLength(4)
  })
})

describe('computeA4SliceBounds', () => {
  it('keeps a single slice when total height is within 1.15x of one A4 page', () => {
    const width = 1000
    const target = Math.round(width * A4_RATIO)
    expect(computeA4SliceBounds(target, width)).toEqual([{ top: 0, height: target }])
    expect(computeA4SliceBounds(Math.round(target * 1.1), width)).toEqual([{ top: 0, height: Math.round(target * 1.1) }])
  })

  it('splits tall pages into contiguous A4 slices with zero gaps or overlap', () => {
    const width = 1000
    const total = 5200
    const slices = computeA4SliceBounds(total, width)
    expect(slices.length).toBeGreaterThanOrEqual(3)
    let cursor = 0
    for (const slice of slices) {
      expect(slice.top).toBe(cursor)
      expect(slice.height).toBeGreaterThan(0)
      expect(slice.height).toBeLessThanOrEqual(WEBP_SAFE_MAX_HEIGHT)
      cursor += slice.height
    }
    expect(cursor).toBe(total)
  })

  it('snaps each cut onto a low-variance blank margin row within ±12% of A4 height', () => {
    const width = 1000
    const target = Math.round(width * A4_RATIO) // 1414
    const total = 3200
    // High variance everywhere (text lines) except a clean blank margin at y = target - 60.
    const variances = new Float32Array(total).fill(45)
    const blankRow = target - 60
    variances[blankRow] = 0
    const slices = computeA4SliceBounds(total, width, variances)
    expect(slices[0]).toEqual({ top: 0, height: blankRow })
    expect(slices[1]?.top).toBe(blankRow)
    expect(slices.reduce((sum, s) => sum + s.height, 0)).toBe(total)
  })
})

describe('formatBytes & captureDownloadSlug', () => {
  it('formats bytes cleanly into B, KB, and MB', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(310 * 1024)).toBe('310 KB')
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3 MB')
  })

  it('produces safe filename slugs', () => {
    expect(captureDownloadSlug('  Web / Performance: Guide? ')).toBe('Web-Performance-Guide')
    expect(captureDownloadSlug('')).toBe('webside-capture')
  })
})
