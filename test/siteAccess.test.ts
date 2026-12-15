import { describe, expect, it } from 'vitest'
import { isAccessBlockable, isQuoteUnavailableUrl, originPatternForUrl } from '../src/siteAccess'

describe('originPatternForUrl', () => {
  it('covers the whole site of a web page', () => {
    expect(originPatternForUrl('https://example.com/a/b?q=1#x')).toBe('https://example.com/*')
    expect(originPatternForUrl('http://example.com:8080/')).toBe('http://example.com/*')
    expect(originPatternForUrl('https://sub.example.com/')).toBe('https://sub.example.com/*')
  })

  it('has no pattern for anything but http and https', () => {
    expect(originPatternForUrl('chrome://newtab/')).toBeUndefined()
    expect(originPatternForUrl('file:///tmp/a.html')).toBeUndefined()
    expect(originPatternForUrl('not a url')).toBeUndefined()
    expect(originPatternForUrl(undefined)).toBeUndefined()
  })
})

describe('isAccessBlockable', () => {
  it('is true for normal web pages', () => {
    expect(isAccessBlockable('https://example.com/')).toBe(true)
    expect(isAccessBlockable('http://localhost:3000/x')).toBe(true)
  })

  it('is false for pages nobody can read or allow', () => {
    expect(isAccessBlockable('chrome://extensions/')).toBe(false)
    expect(isAccessBlockable('chrome-extension://abc/page.html')).toBe(false)
    expect(isAccessBlockable('https://chromewebstore.google.com/detail/x')).toBe(false)
    expect(isAccessBlockable('https://chrome.google.com/webstore/detail/x')).toBe(false)
    expect(isAccessBlockable('https://example.com/paper.PDF')).toBe(false)
    expect(isAccessBlockable(undefined)).toBe(false)
  })

  it('keeps other chrome.google.com pages blockable', () => {
    expect(isAccessBlockable('https://chrome.google.com/other')).toBe(true)
  })
})

describe('isQuoteUnavailableUrl', () => {
  it('is true for pages Chrome keeps closed to extensions', () => {
    expect(isQuoteUnavailableUrl('https://chromewebstore.google.com/detail/webside/abc')).toBe(true)
    expect(isQuoteUnavailableUrl('https://chrome.google.com/webstore/detail/abc')).toBe(true)
    expect(isQuoteUnavailableUrl('https://example.com/report.pdf')).toBe(true)
    expect(isQuoteUnavailableUrl('https://example.com/report.PDF')).toBe(true)
    expect(isQuoteUnavailableUrl('chrome://newtab/')).toBe(true)
    expect(isQuoteUnavailableUrl('chrome-extension://abc/viewer.html')).toBe(true)
    expect(isQuoteUnavailableUrl('about:blank')).toBe(true)
  })

  it('is false for normal web pages and file URLs (which can be allowed per extension)', () => {
    expect(isQuoteUnavailableUrl('https://example.com/')).toBe(false)
    expect(isQuoteUnavailableUrl('http://localhost:5173/')).toBe(false)
    expect(isQuoteUnavailableUrl('https://chrome.google.com/other')).toBe(false)
    expect(isQuoteUnavailableUrl('file:///tmp/notes.html')).toBe(false)
    expect(isQuoteUnavailableUrl(undefined)).toBe(false)
  })
})
