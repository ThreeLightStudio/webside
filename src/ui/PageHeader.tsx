import type { ReactNode } from 'react'

export type PageHeaderProps = {
  title: string
  /** The line under the title: address and note count. */
  subtitle?: ReactNode
  /** Icon buttons at the right of the title row (36px each). */
  actions?: ReactNode
  /** At the right of the subtitle row: copy button or its confirmation. */
  trailing?: ReactNode
}

export function PageHeader({ title, subtitle, actions, trailing }: PageHeaderProps) {
  return (
    <header className="ws-header">
      <div className="ws-header__row">
        <strong className="ws-header__title" title={title}>{title}</strong>
        {actions}
      </div>
      {subtitle !== undefined || trailing ? (
        <div className="ws-header__row ws-header__row--sub">
          <span className="ws-header__subtitle">{subtitle}</span>
          {trailing}
        </div>
      ) : null}
    </header>
  )
}

/** Confirmation chip that replaces the copy button for a moment (`role="status"`). */
export function HeaderStatus({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <span role="status" className="ws-header__status">
      {icon}
      {children}
    </span>
  )
}

/** Grey bars standing in for the header while the app opens. */
export function HeaderSkeleton() {
  return (
    <header className="ws-header ws-header--skeleton" aria-hidden="true">
      <span className="ws-skeleton-bar" style={{ width: 220 }} />
      <span className="ws-skeleton-bar" style={{ width: 120 }} />
    </header>
  )
}
