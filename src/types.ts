/** The browser tab a memo is being attached to. */
export type ActiveTab = {
  /** Chrome's tab id, when the tab came from the browser. */
  tabId?: number
  title: string
  url: string
}

/**
 * One memo attached to the page that was in view. The unit is the page (its
 * URL), not a project or session: memos of the same page line up by time.
 */
export type PageMemo = {
  id: string
  url: string
  title?: string
  note: string
  /** Text that was selected on the page when the memo was written. */
  selectedText?: string
  /** Playback position, in seconds, of the page's video when the memo was written. */
  mediaTimeSeconds?: number
  createdAt: string
  /** Set when the note was edited after it was written. */
  updatedAt?: string
}

export type ChromeSurface = 'sidepanel' | 'options'
