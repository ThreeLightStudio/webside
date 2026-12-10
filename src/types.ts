import type { MemoPosition } from './memoPosition'
import type { MemoCapture } from './picker/types'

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
  /** An element or region picked on the page; its image is in the image store. */
  capture?: MemoCapture
  /** Where on the page the memo was written; absent on memos saved before this was kept and on pages that cannot be read. */
  position?: MemoPosition
  /** Legacy value from an earlier version (video playback position, in seconds); no longer captured or shown, kept so exports stay lossless. */
  mediaTimeSeconds?: number
  createdAt: string
  /** Set when the note was edited after it was written. */
  updatedAt?: string
}

export type ChromeSurface = 'sidepanel' | 'options'
