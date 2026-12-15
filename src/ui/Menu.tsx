import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode, Ref } from 'react'

export type MenuItem = {
  id: string
  label: string
  icon?: ReactNode
  /** Single-letter shortcut shown on the right and active while the menu is open (e.g. 'C', 'E', 'D'). */
  shortcut?: string
  /** Red text, for the one destructive item. */
  danger?: boolean
  onSelect: () => void
}

/** Matches a single-letter menu shortcut regardless of keyboard layout (e.g. Korean IME). */
export function matchMenuShortcut(
  items: ReadonlyArray<Pick<MenuItem, 'id' | 'shortcut'>>,
  event: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'repeat'>
): string | undefined {
  if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return undefined
  const key = event.key.length === 1 ? event.key.toUpperCase() : ''
  for (const item of items) {
    if (!item.shortcut) continue
    const target = item.shortcut.toUpperCase()
    if (key === target || event.code === `Key${target}`) return item.id
  }
  return undefined
}

/** What a trigger button must spread onto itself. */
export type MenuTriggerProps = {
  ref: Ref<HTMLButtonElement>
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls': string | undefined
  onClick: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

export type MenuProps = {
  items: MenuItem[]
  /** Accessible name of the popover. */
  label: string
  trigger: (props: MenuTriggerProps) => ReactNode
  /** Called after the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
}

const GAP = 4

/**
 * A popover menu with its trigger. Keyboard: ArrowDown/ArrowUp/Home/End move,
 * Enter or Space picks, Esc closes and returns focus to the trigger, Tab closes.
 * The popover is fixed-positioned so a scrolling list never clips it.
 */
export function Menu({ items, label, trigger, onOpenChange }: MenuProps) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; right: number } | undefined>(undefined)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  /** Shortcut captured on keydown and executed on keyup so the keypress cannot leak into a newly focused editor. */
  const pendingShortcutRef = useRef<{ code: string; key: string; onSelect: () => void } | undefined>(undefined)
  const menuId = useId()

  const change = useCallback((next: boolean) => {
    setOpen(next)
    if (!next) {
      setPosition(undefined)
      pendingShortcutRef.current = undefined
    }
    onOpenChange?.(next)
  }, [onOpenChange])

  const close = useCallback((returnFocus: boolean) => {
    change(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [change])

  useLayoutEffect(() => {
    if (!open) return
    const anchor = triggerRef.current?.getBoundingClientRect()
    const popover = popoverRef.current
    if (!anchor || !popover) return
    const below = anchor.bottom + GAP
    const fitsBelow = below + popover.offsetHeight <= window.innerHeight
    setPosition({
      top: fitsBelow ? below : Math.max(GAP, anchor.top - GAP - popover.offsetHeight),
      right: Math.max(GAP, window.innerWidth - anchor.right)
    })
  }, [open])

  const positioned = position !== undefined
  useEffect(() => {
    // Focus the first item once, when the popover has its place.
    if (open && positioned) itemRefs.current[0]?.focus()
  }, [open, positioned])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      change(false)
    }
    const dismiss = () => change(false)
    const onKeyUp = (event: globalThis.KeyboardEvent) => {
      const pending = pendingShortcutRef.current
      if (!pending) return
      if (event.code !== pending.code && event.key.toUpperCase() !== pending.key) return
      pendingShortcutRef.current = undefined
      event.preventDefault()
      event.stopPropagation()
      close(false)
      pending.onSelect()
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [open, change, close])

  const focusItem = (index: number) => {
    const count = items.length
    itemRefs.current[((index % count) + count) % count]?.focus()
  }

  const runShortcut = (event: KeyboardEvent<HTMLButtonElement>) => {
    const matchedId = matchMenuShortcut(items, event)
    if (!matchedId) return
    const target = items.find((item) => item.id === matchedId)
    if (!target) return
    event.preventDefault()
    event.stopPropagation()
    pendingShortcutRef.current = { code: event.code, key: target.shortcut?.toUpperCase() ?? '', onSelect: target.onSelect }
  }

  const onItemKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); focusItem(index + 1); return
      case 'ArrowUp': event.preventDefault(); focusItem(index - 1); return
      case 'Home': event.preventDefault(); focusItem(0); return
      case 'End': event.preventDefault(); focusItem(items.length - 1); return
      case 'Escape': event.preventDefault(); event.stopPropagation(); close(true); return
      case 'Tab': change(false); return
    }
    runShortcut(event)
  }

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault()
      change(true)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close(true)
    } else if (open) {
      runShortcut(event)
    }
  }

  return (
    <span className="ws-menu">
      {trigger({
        ref: triggerRef,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: () => change(!open),
        onKeyDown: onTriggerKeyDown
      })}
      {open ? (
        <div
          ref={popoverRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className="ws-menu__popover"
          style={position ? { top: position.top, right: position.right } : { top: 0, right: 0, visibility: 'hidden' }}
        >
          {items.map((item, index) => (
            <button
              key={item.id}
              ref={(element) => { itemRefs.current[index] = element }}
              type="button"
              role="menuitem"
              aria-keyshortcuts={item.shortcut ? item.shortcut.toLowerCase() : undefined}
              className={`ws-menu__item${item.danger ? ' ws-menu__item--danger' : ''}`}
              onKeyDown={(event) => onItemKeyDown(event, index)}
              onClick={() => {
                close(false)
                item.onSelect()
              }}
            >
              {item.icon}
              <span className="ws-menu__label">{item.label}</span>
              {item.shortcut ? <kbd className="ws-menu__key" aria-hidden="true">{item.shortcut}</kbd> : null}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  )
}
