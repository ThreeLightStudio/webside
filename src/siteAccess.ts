/** Pure rules for the optional site access that lets Webside read the selected text. */

const WEB_STORE_HOSTS = new Set(['chromewebstore.google.com', 'chrome.google.com'])

function parseWebUrl(url: string | undefined): URL | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * The host permission that covers a web page's whole site: `https://example.com/*`.
 * The port is left out: Chrome host permissions cover every port of a host.
 * Undefined for anything but http(s).
 */
export function originPatternForUrl(url: string | undefined): string | undefined {
  const parsed = parseWebUrl(url)
  return parsed ? `${parsed.protocol}//${parsed.hostname}/*` : undefined
}

/**
 * Whether Chrome keeps extension scripts out of this page altogether
 * (the Chrome Web Store, the PDF viewer, `chrome://` pages such as the new tab, …),
 * so granting site access cannot make quotes or picking work here.
 */
export function isQuoteUnavailableUrl(url: string | undefined): boolean {
  if (!url) return false
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    if (!parsed.host) return true
    if (WEB_STORE_HOSTS.has(parsed.hostname) && (parsed.hostname !== 'chrome.google.com' || parsed.pathname.startsWith('/webstore'))) return true
    if (parsed.pathname.toLowerCase().endsWith('.pdf')) return true
    return false
  }
  // `file:` can be allowed in chrome://extensions, so only runtime refusal marks it unavailable.
  return parsed.protocol !== 'file:'
}

/**
 * Whether a page refusing script injection means "Webside has no access here"
 * (a normal web page the user could allow) rather than a page nobody can read:
 * the Chrome Web Store and the PDF viewer stay as they are.
 */
export function isAccessBlockable(url: string | undefined): boolean {
  const parsed = parseWebUrl(url)
  if (!parsed) return false
  return !isQuoteUnavailableUrl(url)
}
