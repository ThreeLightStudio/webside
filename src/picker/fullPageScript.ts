/**
 * Functions executed inside the target web page via `chrome.scripting.executeScript`.
 * Each function MUST be completely self-contained (no imports or outer closures).
 */

export type FullPageMetrics = {
  scrollHeight: number
  viewportWidth: number
  viewportHeight: number
  devicePixelRatio: number
}

export type FullPageStepResult = {
  scrollY: number
  scrollHeight: number
}

type SavedFixed = {
  element: HTMLElement
  visibility: string
  transition: string
}

type FullPageState = {
  scrollX: number
  scrollY: number
  scrollBehavior: string
  bodyScrollBehavior: string
  styleTag?: HTMLStyleElement
  hidden: SavedFixed[]
  hiddenSet: Set<HTMLElement>
}

declare global {
  interface Window {
    __wsFullPageState?: FullPageState
  }
}

/**
 * Saves current scroll state, overrides any CSS `scroll-behavior: smooth` (even `!important`),
 * jumps immediately to the very top (`y = 0`), waits until the scroll position and paint settle,
 * and reports document dimensions.
 */
export function prepareFullPage(): Promise<FullPageMetrics> {
  const scroller = document.scrollingElement ?? document.documentElement
  const rootStyle = document.documentElement.style
  const bodyStyle = document.body?.style

  const styleTag = document.createElement('style')
  styleTag.id = '__ws-fullpage-style'
  styleTag.textContent = 'html, body { scroll-behavior: auto !important; }'
  ;(document.head ?? document.documentElement).appendChild(styleTag)

  window.__wsFullPageState = {
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    scrollBehavior: rootStyle.scrollBehavior,
    bodyScrollBehavior: bodyStyle?.scrollBehavior ?? '',
    styleTag,
    hidden: [],
    hiddenSet: new Set()
  }

  rootStyle.scrollBehavior = 'auto'
  if (bodyStyle) bodyStyle.scrollBehavior = 'auto'

  const jumpTop = () => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
    document.documentElement.scrollTop = 0
    if (document.body) document.body.scrollTop = 0
    scroller.scrollTop = 0
  }

  jumpTop()

  return new Promise((resolve) => {
    let tries = 0
    const settle = () => {
      if (window.scrollY > 0 && tries < 8) {
        tries += 1
        jumpTop()
        requestAnimationFrame(settle)
        return
      }
      // Give the browser compositor one extra beat after reaching top so frame 0 paints at y = 0.
      setTimeout(() => {
        requestAnimationFrame(() => {
          const activeScroller = document.scrollingElement ?? document.documentElement
          resolve({
            scrollHeight: Math.max(activeScroller.scrollHeight, window.innerHeight),
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            devicePixelRatio: window.devicePixelRatio || 1
          })
        })
      }, 60)
    }
    requestAnimationFrame(() => requestAnimationFrame(settle))
  })
}

/**
 * Scrolls immediately to `targetY`. When `hideFixed` is true (every frame after the first),
 * temporarily hides `position: fixed` and `position: sticky` elements so headers
 * and floating widgets are captured once at the top and never stamped down the page.
 */
export function scrollFullPageStep(targetY: number, hideFixed: boolean): Promise<FullPageStepResult> {
  const state = window.__wsFullPageState
  if (hideFixed && state) {
    const nodes = document.querySelectorAll<HTMLElement>('*')
    for (let i = 0; i < nodes.length; i += 1) {
      const el = nodes[i]
      if (state.hiddenSet.has(el)) continue
      const style = window.getComputedStyle(el)
      if ((style.position === 'fixed' || style.position === 'sticky') && style.visibility !== 'hidden' && style.display !== 'none') {
        state.hiddenSet.add(el)
        state.hidden.push({ element: el, visibility: el.style.visibility, transition: el.style.transition })
        el.style.transition = 'none'
        el.style.visibility = 'hidden'
      }
    }
  }

  const scroller = document.scrollingElement ?? document.documentElement
  window.scrollTo({ top: targetY, left: window.scrollX, behavior: 'instant' as ScrollBehavior })
  scroller.scrollTop = targetY

  return new Promise((resolve) => {
    setTimeout(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const activeScroller = document.scrollingElement ?? document.documentElement
          resolve({
            scrollY: window.scrollY,
            scrollHeight: Math.max(activeScroller.scrollHeight, window.innerHeight)
          })
        })
      })
    }, 50)
  })
}

/** Restores every temporarily hidden fixed/sticky element, scroll behavior, and original scroll offset. */
export function restoreFullPage(): void {
  const state = window.__wsFullPageState
  if (!state) return
  for (const item of state.hidden) {
    item.element.style.visibility = item.visibility
    item.element.style.transition = item.transition
  }
  window.scrollTo({ top: state.scrollY, left: state.scrollX, behavior: 'instant' as ScrollBehavior })
  state.styleTag?.remove()
  document.documentElement.style.scrollBehavior = state.scrollBehavior
  if (document.body) document.body.style.scrollBehavior = state.bodyScrollBehavior
  delete window.__wsFullPageState
}
