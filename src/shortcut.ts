/** The "save" shortcut as the hints show it: ⌘↵ on Apple platforms, Ctrl+Enter elsewhere. */
export function saveShortcutLabel(platform: string | undefined): string {
  return /mac|iphone|ipad/i.test(platform ?? '') ? '⌘↵' : 'Ctrl+Enter'
}

export function currentSaveShortcutLabel(): string {
  if (typeof navigator === 'undefined') return saveShortcutLabel(undefined)
  const withUserAgentData = navigator as Navigator & { userAgentData?: { platform?: string } }
  return saveShortcutLabel(withUserAgentData.userAgentData?.platform ?? navigator.platform)
}
