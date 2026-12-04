import type { ReactNode } from 'react'

export type NoticeAction = {
  label: string
  icon?: ReactNode
  onClick: () => void
}

export type NoticeProps = {
  /** info: grey status line. error: red, announced at once. undo: dashed "deleted" bar. */
  tone?: 'info' | 'error' | 'undo'
  icon?: ReactNode
  action?: NoticeAction
  className?: string
  children: ReactNode
}

/** Quiet inline notice: `role="alert"` for errors, `role="status"` for the rest. */
export function Notice({ tone = 'info', icon, action, className, children }: NoticeProps) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`ws-notice ws-notice--${tone}${className ? ` ${className}` : ''}`}>
      {icon}
      <span className="ws-notice__text">{children}</span>
      {action ? (
        <button type="button" className="ws-notice__button" onClick={action.onClick}>
          {action.icon}
          {action.label}
        </button>
      ) : null}
    </div>
  )
}

export type EmptyStateProps = {
  title: string
  /** A small picture above the title, e.g. a lock for a page that cannot take notes. */
  icon?: ReactNode
  children?: ReactNode
  /** `alert` for a failure, `status` for loading, none for a plain empty state. */
  role?: 'alert' | 'status'
  action?: ReactNode
}

/** Centered title and one line of help, for empty, unsupported, loading and failed screens. */
export function EmptyState({ title, icon, children, role, action }: EmptyStateProps) {
  return (
    <div className="ws-empty" role={role}>
      {icon ? <span className="ws-empty__icon" aria-hidden="true">{icon}</span> : null}
      {title ? <strong className="ws-empty__title">{title}</strong> : null}
      {children ? <p className="ws-empty__body">{children}</p> : null}
      {action ? <div className="ws-empty__action">{action}</div> : null}
    </div>
  )
}
