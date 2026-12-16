/** True for Webside's own onboarding / What's New guide tab (`guide.html`). */
export function isGuideUrl(url: string | undefined): boolean {
  if (!url) return false
  try {
    const destination = new URL(url)
    const isExtensionGuide = destination.protocol === 'chrome-extension:' && destination.pathname === '/guide.html'
    const isLocalGuide = (destination.hostname === 'localhost' || destination.hostname === '127.0.0.1') && destination.pathname === '/guide.html'
    return isExtensionGuide || isLocalGuide
  } catch {
    return false
  }
}

/** False for pages a memo cannot be attached to: Chrome's own pages, except the new tab. */
export function canCaptureOnUrl(url: string | undefined): boolean {
  if (!url) return false
  try {
    const destination = new URL(url)
    return destination.protocol !== 'chrome:' || (destination.hostname === 'newtab' && destination.pathname === '/')
  } catch {
    return false
  }
}

/** The address as the header shows it: the host for web pages, Webside for the guide, the whole address otherwise. */
export function pageHostLabel(url: string): string {
  if (isGuideUrl(url)) return 'Webside'
  try {
    const destination = new URL(url)
    if ((destination.protocol === 'http:' || destination.protocol === 'https:') && destination.host) return destination.host
  } catch {
    // Not a URL: show it as it is.
  }
  return url
}

/** What a memo's link may open: the web address itself, `newtab` for Chrome's new tab, nothing otherwise. */
export function openableTarget(url: string): string | 'newtab' | undefined {
  try {
    const destination = new URL(url)
    if (destination.protocol === 'http:' || destination.protocol === 'https:') return destination.toString()
    if (destination.protocol === 'chrome:' && destination.hostname === 'newtab' && destination.pathname === '/') return 'newtab'
  } catch {
    // Not a URL.
  }
  return undefined
}
