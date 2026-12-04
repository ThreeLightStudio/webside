import { describe, expect, it } from 'vitest'
import { canCaptureOnUrl, openableTarget, pageHostLabel } from '../src/pageRules'

describe('canCaptureOnUrl', () => {
  it('allows web pages and the new tab', () => {
    expect(canCaptureOnUrl('https://example.com/a')).toBe(true)
    expect(canCaptureOnUrl('http://localhost:5173/')).toBe(true)
    expect(canCaptureOnUrl('chrome://newtab/')).toBe(true)
  })

  it('refuses other Chrome pages, a missing address and junk', () => {
    expect(canCaptureOnUrl('chrome://extensions')).toBe(false)
    expect(canCaptureOnUrl('chrome://newtab/other')).toBe(false)
    expect(canCaptureOnUrl(undefined)).toBe(false)
    expect(canCaptureOnUrl('')).toBe(false)
    expect(canCaptureOnUrl('not a url')).toBe(false)
  })
})

describe('pageHostLabel', () => {
  it('shows the host of a web page and the whole address of anything else', () => {
    expect(pageHostLabel('https://example.com/a/b?c=1')).toBe('example.com')
    expect(pageHostLabel('http://localhost:5173/x')).toBe('localhost:5173')
    expect(pageHostLabel('chrome://extensions')).toBe('chrome://extensions')
    expect(pageHostLabel('not a url')).toBe('not a url')
  })
})

describe('openableTarget', () => {
  it('opens web pages and the new tab only', () => {
    expect(openableTarget('https://example.com/a')).toBe('https://example.com/a')
    expect(openableTarget('chrome://newtab/')).toBe('newtab')
    expect(openableTarget('chrome://extensions')).toBeUndefined()
    expect(openableTarget('javascript:alert(1)')).toBeUndefined()
    expect(openableTarget('file:///etc/passwd')).toBeUndefined()
    expect(openableTarget('nope')).toBeUndefined()
  })
})
