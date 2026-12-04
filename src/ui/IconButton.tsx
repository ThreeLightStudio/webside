import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

/**
 * ghost: transparent, muted (header, 36 or 28). field: ghost inside the input box.
 * solid: the filled send / save button. mark: on the yellow quote background.
 */
export type IconButtonVariant = 'ghost' | 'field' | 'solid' | 'mark'

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-label'> & {
  /** Required: the accessible name, since there is no visible text. */
  label: string
  icon: ReactNode
  variant?: IconButtonVariant
  /** 36 by default; `sm` is 28. */
  size?: 'md' | 'sm'
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, variant = 'ghost', size = 'md', className, ...rest },
  ref
) {
  const classes = ['ws-icon-button', size === 'sm' ? 'ws-icon-button--sm' : '', variant !== 'ghost' ? `ws-icon-button--${variant}` : '', className ?? '']
  return (
    <button ref={ref} type="button" aria-label={label} className={classes.filter(Boolean).join(' ')} {...rest}>
      {icon}
    </button>
  )
})
