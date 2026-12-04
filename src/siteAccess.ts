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
 * Whether a page refusing script injection means "Webside has no access here"
 * (a normal web page the user could allow) rather than a page nobody can read:
 * the Chrome Web Store and the PDF viewer stay as they are.
 */
export function isAccessBlockable(url: string | undefined): boolean {
  const parsed = parseWebUrl(url)
  if (!parsed) return false
  if (WEB_STORE_HOSTS.has(parsed.hostname) && (parsed.hostname !== 'chrome.google.com' || parsed.pathname.startsWith('/webstore'))) return false
  if (parsed.pathname.toLowerCase().endsWith('.pdf')) return false
  return true
}
