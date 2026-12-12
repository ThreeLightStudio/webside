import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * Whether any of the line-clamped elements hides text. Measured while `clamped`
 * is true and again when an element changes size (the side panel can be
 * resized); while unclamped the last answer is kept, so a "show less" button
 * stays. `content` re-measures when the text changes.
 */
export function useClampOverflow(refs: ReadonlyArray<RefObject<HTMLElement | null>>, clamped: boolean, content: string): boolean {
  const [overflowing, setOverflowing] = useState(false)

  useLayoutEffect(() => {
    if (!clamped) return
    const elements = refs.map((ref) => ref.current).filter((element): element is HTMLElement => element !== null)
    const measure = () => setOverflowing(elements.some((element) => element.scrollHeight > element.clientHeight + 1))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    for (const element of elements) observer.observe(element)
    return () => observer.disconnect()
    // The refs are stable objects; their elements are read when this runs.
  }, [clamped, content])

  return overflowing
}
