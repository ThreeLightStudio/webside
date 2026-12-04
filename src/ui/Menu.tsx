import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode, Ref } from 'react'

export type MenuItem = {
  id: string
  label: string
  icon?: ReactNode
  /** Red text, for the one destructive item. */
  danger?: boolean
  onSelect: () => void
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
  const menuId = useId()

  const change = useCallback((next: boolean) => {
    setOpen(next)
    if (!next) setPosition(undefined)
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
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', dismiss)
    window.addEventListener('blur', dismiss)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', dismiss)
      window.removeEventListener('blur', dismiss)
    }
  }, [open, change])

  const focusItem = (index: number) => {
    const count = items.length
    itemRefs.current[((index % count) + count) % count]?.focus()
  }

  const onItemKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); focusItem(index + 1); break
      case 'ArrowUp': event.preventDefault(); focusItem(index - 1); break
      case 'Home': event.preventDefault(); focusItem(0); break
      case 'End': event.preventDefault(); focusItem(items.length - 1); break
      case 'Escape': event.preventDefault(); event.stopPropagation(); close(true); break
      case 'Tab': change(false); break
    }
  }

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault()
      change(true)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close(true)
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
              className={`ws-menu__item${item.danger ? ' ws-menu__item--danger' : ''}`}
              onKeyDown={(event) => onItemKeyDown(event, index)}
              onClick={() => {
                close(false)
                item.onSelect()
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  )
}
