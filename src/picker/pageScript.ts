import type { PickedElement, PickerLabels, PickRect, PickResult } from './types'

/**
 * The picker overlay. Runs inside the page through scripting.executeScript, so
 * it must not reference anything outside its body (constants are repeated
 * here on purpose). Resolves once the user clicks an element, drags a region
 * or cancels; executeScript hands the resolved value back to the panel.
 *
 * Keys reach it two ways: as keydown on the page (when the page has focus) and
 * as `webside:picker-key` messages from the panel (when the panel has focus,
 * e.g. right after its button was pressed).
 */
export function runPicker(labels: PickerLabels): Promise<PickResult> {
  const CANCEL_GLOBAL = '__websidePickerCancel'
  const KEY_MESSAGE = 'webside:picker-key'
  const DRAG_THRESHOLD_PX = 6
  const MIN_REGION_PX = 4
  const TRAILING_CLICK_MS = 500
  const SETTLE_MS = 120
  const LANDMARK_ROLES = ['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'form', 'search', 'dialog', 'region']

  const scope = window as unknown as Record<string, (() => void) | undefined>
  // A picker still open from an earlier press: close it before starting again.
  scope[CANCEL_GLOBAL]?.()

  return new Promise<PickResult>((resolve) => {
    // ── Overlay: a top-layer host with a closed shadow root ──────────────────
    const host = document.createElement('div')
    const hostStyle: Array<[string, string]> = [
      ['position', 'fixed'], ['inset', '0'], ['width', '100vw'], ['height', '100vh'], ['max-width', 'none'], ['max-height', 'none'],
      ['margin', '0'], ['padding', '0'], ['border', '0'], ['background', 'transparent'], ['overflow', 'visible'],
      ['display', 'block'], ['pointer-events', 'none'], ['z-index', '2147483647']
    ]
    // Set through CSSOM, which a page's style-src policy does not block.
    for (const [property, value] of hostStyle) host.style.setProperty(property, value, 'important')
    const root = host.attachShadow({ mode: 'closed' })
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(`
      [hidden] { display: none !important; }
      div { position: fixed; box-sizing: border-box; pointer-events: none; }
      .box { border: 2px solid #2563eb; background: rgba(37, 99, 235, 0.12); border-radius: 2px; }
      .region { border: 2px dashed #2563eb; background: rgba(37, 99, 235, 0.08); }
      .label, .hint { font: 12px/1.4 system-ui, sans-serif; color: #fff; background: #1b1b1a; border-radius: 4px; padding: 3px 7px; white-space: nowrap; }
      .label { max-width: 60vw; overflow: hidden; text-overflow: ellipsis; }
      .hint { top: 10px; left: 50%; transform: translateX(-50%); padding: 6px 10px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25); }
    `)
    root.adoptedStyleSheets = [sheet]
    const makeLayer = (className: string) => {
      const layer = document.createElement('div')
      layer.className = className
      layer.hidden = true
      return layer
    }
    const box = makeLayer('box')
    const label = makeLayer('label')
    const region = makeLayer('region')
    const hint = makeLayer('hint')
    hint.textContent = labels.hint
    hint.hidden = false
    root.append(box, label, region, hint)

    // Crosshair everywhere and no text selection while dragging a region.
    const pageSheet = new CSSStyleSheet()
    pageSheet.replaceSync('*, *::before, *::after { cursor: crosshair !important; user-select: none !important; -webkit-user-select: none !important; }')
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageSheet]

    document.documentElement.append(host)
    try {
      // The top layer stays above the page's own z-index stacks and dialogs.
      host.setAttribute('popover', 'manual')
      host.showPopover()
    } catch {
      // No popover support: the z-index above has to do.
    }

    // ── Reading the page ─────────────────────────────────────────────────────
    const clip = (value: string | null | undefined, max: number) => {
      const text = (value ?? '').replace(/\s+/g, ' ').trim()
      if (!text) return undefined
      return text.length > max ? `${text.slice(0, max - 1)}…` : text
    }

    const parentOf = (element: Element): Element | null => {
      if (element.parentElement) return element.parentElement
      const rootNode = element.getRootNode()
      return rootNode instanceof ShadowRoot ? rootNode.host : null
    }

    /** The innermost element under the point, entering open shadow roots. */
    const elementAt = (x: number, y: number): Element | null => {
      let element = document.elementFromPoint(x, y)
      while (element?.shadowRoot) {
        const inner = element.shadowRoot.elementFromPoint(x, y)
        if (!inner || inner === element) break
        element = inner
      }
      return element === host ? null : element
    }

    const roleOf = (element: Element): string | undefined => {
      const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0]
      if (explicit) return explicit
      const tag = element.localName
      if (/^h[1-6]$/.test(tag)) return 'heading'
      switch (tag) {
        case 'a': return element.hasAttribute('href') ? 'link' : undefined
        case 'button': return 'button'
        case 'nav': return 'navigation'
        case 'header': return 'banner'
        case 'footer': return 'contentinfo'
        case 'main': return 'main'
        case 'aside': return 'complementary'
        case 'form': return 'form'
        case 'search': return 'search'
        case 'dialog': return 'dialog'
        case 'article': return 'article'
        case 'section': return element.hasAttribute('aria-label') || element.hasAttribute('aria-labelledby') ? 'region' : undefined
        case 'img': return 'img'
        case 'ul': case 'ol': return 'list'
        case 'li': return 'listitem'
        case 'table': return 'table'
        case 'select': return 'combobox'
        case 'textarea': return 'textbox'
        case 'input': {
          const type = (element.getAttribute('type') ?? 'text').toLowerCase()
          if (type === 'checkbox' || type === 'radio') return type
          if (type === 'button' || type === 'submit' || type === 'reset') return 'button'
          return 'textbox'
        }
        default: return undefined
      }
    }

    const cssPath = (element: Element): string => {
      const parts: string[] = []
      let node: Element | null = element
      while (node && node !== document.documentElement && parts.length < 6) {
        if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) {
          parts.unshift(`#${CSS.escape(node.id)}`)
          break
        }
        let part = node.localName
        const parent: Element | null = node.parentElement
        if (parent) {
          const current = node
          const siblings = Array.from(parent.children).filter((child) => child.localName === current.localName)
          if (siblings.length > 1) part += `:nth-of-type(${siblings.indexOf(current) + 1})`
        }
        parts.unshift(part)
        node = parent
      }
      return parts.join(' > ')
    }

    /**
     * The outline above an element: of the headings before it in the
     * document, the last one of each level that is still open, outermost
     * first. A heading the element sits inside is its own text, not context.
     */
    const headingsAbove = (element: Element): string[] => {
      let anchor = element
      for (let rootNode = anchor.getRootNode(); rootNode instanceof ShadowRoot; rootNode = anchor.getRootNode()) anchor = rootNode.host
      const outline: Array<{ level: number; text: string }> = []
      for (const heading of Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]'))) {
        const position = anchor.compareDocumentPosition(heading)
        if (position & Node.DOCUMENT_POSITION_FOLLOWING) break
        if (!(position & Node.DOCUMENT_POSITION_PRECEDING) || position & Node.DOCUMENT_POSITION_CONTAINS) continue
        const text = clip(heading.textContent, 60)
        if (!text) continue
        const tagLevel = /^h([1-6])$/.exec(heading.localName)?.[1]
        const level = tagLevel ? Number(tagLevel) : Number(heading.getAttribute('aria-level')) || 2
        while (outline.length > 0 && (outline[outline.length - 1]?.level ?? 0) >= level) outline.pop()
        outline.push({ level, text })
      }
      return outline.slice(-3).map((entry) => entry.text)
    }

    const describe = (element: Element): PickedElement => {
      const role = roleOf(element)
      const text = clip(element instanceof HTMLElement ? element.innerText : element.textContent, 280)
      const labelledBy = (element.getAttribute('aria-labelledby') ?? '').split(/\s+/)
        .map((id) => (id ? document.getElementById(id)?.textContent : undefined))
        .filter(Boolean).join(' ')
      const name = clip(
        element.getAttribute('aria-label') || labelledBy || element.getAttribute('alt') || element.getAttribute('title') || element.getAttribute('placeholder')
          || (role === 'link' || role === 'button' || role === 'heading' ? text : undefined),
        120
      )
      const selector = cssPath(element)
      const rootNode = element.getRootNode()
      let selectorMatches = 0
      try {
        selectorMatches = (rootNode instanceof ShadowRoot ? rootNode : document).querySelectorAll(selector).length
      } catch {
        selectorMatches = 0
      }
      const landmarks: string[] = []
      for (let parent = parentOf(element); parent; parent = parentOf(parent)) {
        const parentRole = roleOf(parent)
        if (!parentRole || !LANDMARK_ROLES.includes(parentRole)) continue
        const parentName = clip(parent.getAttribute('aria-label'), 40)
        landmarks.unshift(parentName ? `${parentRole} “${parentName}”` : parentRole)
      }
      const testId = element.getAttribute('data-testid') ?? element.getAttribute('data-test') ?? element.getAttribute('data-qa') ?? element.getAttribute('data-cy')
      const classes = Array.from(element.classList).slice(0, 6)
      const href = element instanceof HTMLAnchorElement && element.href ? element.href : undefined
      const src = element instanceof HTMLImageElement ? (element.currentSrc || element.src) : undefined
      return {
        tag: element.localName,
        ...(role ? { role } : {}),
        ...(name ? { name } : {}),
        ...(text ? { text } : {}),
        ...(element.id ? { id: element.id } : {}),
        ...(testId ? { testId } : {}),
        ...(classes.length ? { classes } : {}),
        selector,
        selectorMatches,
        landmarks,
        headings: headingsAbove(element),
        ...(rootNode instanceof ShadowRoot ? { inShadow: true as const } : {}),
        ...(href ? { href } : {}),
        ...(src && !src.startsWith('data:') ? { src } : {})
      }
    }

    // ── State ────────────────────────────────────────────────────────────────
    let base: Element | null = null
    /** How many levels above the hovered element the selection is (↑ / ↓). */
    let depth = 0
    let target: Element | null = null
    let dragStart: { x: number; y: number } | null = null
    let dragRect: PickRect | null = null
    let done = false

    const selected = (): Element | null => {
      let element = base
      let levels = 0
      while (element && levels < depth) {
        const parent = parentOf(element)
        if (!parent || parent === document.documentElement) break
        element = parent
        levels += 1
      }
      // Pressing ↑ at the top does not pile up levels that ↓ must undo.
      depth = levels
      return element
    }

    const place = (layer: HTMLElement, rect: PickRect) => {
      layer.style.left = `${rect.x}px`
      layer.style.top = `${rect.y}px`
      layer.style.width = `${rect.width}px`
      layer.style.height = `${rect.height}px`
    }

    const render = () => {
      if (dragRect) {
        box.hidden = true
        label.hidden = true
        place(region, dragRect)
        region.hidden = false
        return
      }
      region.hidden = true
      target = base ? selected() : null
      if (!target) {
        box.hidden = true
        label.hidden = true
        return
      }
      const rect = target.getBoundingClientRect()
      place(box, rect)
      box.hidden = false
      const role = roleOf(target)
      label.textContent = [target.localName, role, `${Math.round(rect.width)}×${Math.round(rect.height)}`, depth ? `↑${depth}` : undefined].filter(Boolean).join(' · ')
      label.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 120))}px`
      label.style.top = `${rect.top >= 26 ? rect.top - 24 : Math.min(rect.bottom + 4, window.innerHeight - 24)}px`
      label.hidden = false
    }

    const rectOf = (rect: DOMRect): PickRect => ({ x: rect.x, y: rect.y, width: rect.width, height: rect.height })
    const viewport = () => ({ width: window.innerWidth, height: window.innerHeight })

    /** The innermost element that holds the whole region (its corners and centre). */
    const elementHolding = (rect: PickRect): Element | null => {
      const inset = 1
      const points: Array<[number, number]> = [
        [rect.x + inset, rect.y + inset], [rect.x + rect.width - inset, rect.y + inset],
        [rect.x + inset, rect.y + rect.height - inset], [rect.x + rect.width - inset, rect.y + rect.height - inset],
        [rect.x + rect.width / 2, rect.y + rect.height / 2]
      ]
      const elements = points.map(([x, y]) => elementAt(x, y)).filter((element): element is Element => element !== null)
      const [first, ...others] = elements
      if (!first) return null
      const chain = (element: Element) => {
        const list: Element[] = []
        for (let node: Element | null = element; node; node = parentOf(node)) list.push(node)
        return list
      }
      const otherChains = others.map(chain)
      return chain(first).find((candidate) => otherChains.every((list) => list.includes(candidate))) ?? null
    }

    // ── Finishing ────────────────────────────────────────────────────────────
    const block = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const blockedEvents = ['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'contextmenu', 'selectstart', 'dragstart']

    /**
     * A pick ends on pointerup, but the browser still sends mouseup and click
     * after it: swallow those so the link or button under the pick is not used.
     */
    const swallowTrailingClick = () => {
      const trailing = ['mouseup', 'click', 'auxclick']
      const stop = () => {
        clearTimeout(timer)
        for (const type of trailing) window.removeEventListener(type, swallow, true)
      }
      const swallow = (event: Event) => {
        block(event)
        if (event.type !== 'mouseup') stop()
      }
      const timer = setTimeout(stop, TRAILING_CLICK_MS)
      for (const type of trailing) window.addEventListener(type, swallow, true)
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointerup', onPointerUp, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('scroll', render, true)
      window.removeEventListener('resize', render, true)
      window.removeEventListener('pagehide', cancel, true)
      for (const type of blockedEvents) window.removeEventListener(type, block, true)
      chrome.runtime.onMessage.removeListener(onMessage)
      try { host.hidePopover() } catch { /* not a popover */ }
      host.remove()
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== pageSheet)
      if (scope[CANCEL_GLOBAL] === cancel) delete scope[CANCEL_GLOBAL]
    }

    const finish = (result: PickResult) => {
      if (done) return
      done = true
      cleanup()
      // The panel captures the tab as soon as this resolves, so the overlay has
      // to be gone from the screen by then. Two frames mean the page has painted
      // without it; the browser shows that frame a little later, longer when
      // the page is heavy or the area is large, hence the short wait after.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (result.kind === 'cancel') resolve(result)
        else setTimeout(() => resolve(result), SETTLE_MS)
      }))
    }

    function cancel() {
      finish({ kind: 'cancel' })
    }

    const finishElement = () => {
      const element = target ?? (base ? selected() : null)
      if (!element) return
      finish({ kind: 'element', rect: rectOf(element.getBoundingClientRect()), viewport: viewport(), element: describe(element) })
    }

    const finishRegion = (rect: PickRect) => {
      const within = elementHolding(rect)
      const topLeft = elementAt(rect.x + 1, rect.y + 1)
      finish({
        kind: 'region',
        rect,
        viewport: viewport(),
        headings: headingsAbove(topLeft ?? within ?? document.body),
        ...(within ? { within: describe(within) } : {})
      })
    }

    // ── Input ────────────────────────────────────────────────────────────────
    function onPointerMove(event: PointerEvent) {
      if (dragStart) {
        block(event)
        const dx = event.clientX - dragStart.x
        const dy = event.clientY - dragStart.y
        if (dragRect || Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
          dragRect = {
            x: Math.min(dragStart.x, event.clientX),
            y: Math.min(dragStart.y, event.clientY),
            width: Math.abs(dx),
            height: Math.abs(dy)
          }
        }
        render()
        return
      }
      const element = elementAt(event.clientX, event.clientY)
      if (element !== base) {
        base = element
        depth = 0
      }
      render()
    }

    function onPointerDown(event: PointerEvent) {
      if (event.button !== 0) return
      block(event)
      dragStart = { x: event.clientX, y: event.clientY }
      dragRect = null
    }

    function onPointerUp(event: PointerEvent) {
      if (!dragStart) return
      block(event)
      const rect = dragRect
      dragStart = null
      dragRect = null
      swallowTrailingClick()
      if (rect && rect.width >= MIN_REGION_PX && rect.height >= MIN_REGION_PX) finishRegion(rect)
      else finishElement()
    }

    const handleKey = (key: string): boolean => {
      if (key === 'Escape') cancel()
      else if (key === 'Enter') finishElement()
      else if (key === 'ArrowUp') { depth += 1; render() }
      else if (key === 'ArrowDown') { depth = Math.max(0, depth - 1); render() }
      else return false
      return true
    }

    function onKeyDown(event: KeyboardEvent) {
      if (handleKey(event.key)) block(event)
    }

    function onMessage(message: unknown) {
      const request = message as { type?: unknown; key?: unknown } | null
      if (request?.type === KEY_MESSAGE && typeof request.key === 'string') handleKey(request.key)
    }

    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointerup', onPointerUp, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', render, true)
    window.addEventListener('resize', render, true)
    window.addEventListener('pagehide', cancel, true)
    for (const type of blockedEvents) window.addEventListener(type, block, true)
    chrome.runtime.onMessage.addListener(onMessage)
    scope[CANCEL_GLOBAL] = cancel
  })
}
