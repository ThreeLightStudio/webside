import type { PageMemo } from './types'

/** How long the "deleted · undo" bar stays after a delete. */
export const UNDO_WINDOW_MS = 5000

/** The one delete that can still be undone. */
export type PendingUndo = {
  memo: PageMemo
  /** Milliseconds since the epoch when the bar goes away. */
  expiresAt: number
}

/** A second delete simply starts a new window: only one undo is ever pending. */
export function startUndo(memo: PageMemo, now: number): PendingUndo {
  return { memo, expiresAt: now + UNDO_WINDOW_MS }
}

export function isUndoOpen(pending: PendingUndo | undefined, now: number): pending is PendingUndo {
  return pending !== undefined && now < pending.expiresAt
}

export function undoRemainingMs(pending: PendingUndo | undefined, now: number): number {
  return pending ? Math.max(0, pending.expiresAt - now) : 0
}
