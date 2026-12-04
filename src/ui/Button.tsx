import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'text'
/** Heights: lg 44, md 40, sm 36. `text` is always 28. */
export type ButtonSize = 'lg' | 'md' | 'sm'

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  /** Placed after the label, e.g. a chevron on a button that opens a menu. */
  trailingIcon?: ReactNode
  block?: boolean
  type?: 'button' | 'submit'
}

export function Button({ variant = 'primary', size = 'md', icon, trailingIcon, block, type = 'button', className, children, ...rest }: ButtonProps) {
  const classes = ['ws-button', `ws-button--${variant}`, variant !== 'text' ? `ws-button--${size}` : '', block ? 'ws-button--block' : '', className ?? '']
  return (
    <button type={type} className={classes.filter(Boolean).join(' ')} {...rest}>
      {icon}
      {children}
      {trailingIcon}
    </button>
  )
}
