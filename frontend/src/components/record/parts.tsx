// The building blocks of the organization, contact and deal pages.

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** The main column, with the timeline in a column on the right. */
export function RecordLayout({ main, aside }: { main: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(360px,440px)] items-start gap-6">
      <div className="grid min-w-0 gap-6">{main}</div>
      {aside && <aside className="min-w-0">{aside}</aside>}
    </div>
  )
}

export function Panel({
  title,
  count,
  action,
  children,
  className,
  labelledBy,
}: {
  title?: ReactNode
  count?: number
  action?: ReactNode
  children: ReactNode
  className?: string
  labelledBy?: string
}) {
  return (
    <section aria-labelledby={labelledBy} className={cn('rounded-panel bg-surface p-6', className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {title && (
            <h2 id={labelledBy} className="flex items-baseline gap-2 text-base font-semibold">
              {title}
              {/* The gap is only visual: the space keeps the name readable, "Contacts 4" and not "Contacts4". */}
              {count !== undefined && (
                <>
                  {' '}
                  <span className="num text-sm font-medium text-muted-ink">{count}</span>
                </>
              )}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** A labelled figure, such as "Open value $64,000". */
export function Figure({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-xs text-muted-ink">{label}</dt>
      <dd className="num mt-1 text-2xl font-semibold tracking-[-0.01em]">{children}</dd>
    </div>
  )
}

export function Figures({ children }: { children: ReactNode }) {
  return (
    <dl className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-6 border-t border-grid pt-5">
      {children}
    </dl>
  )
}

/** The header panel: the name, badges, details, and the Edit and Delete buttons. */
export function RecordHeader({
  title,
  badges,
  details,
  addedBy,
  actions,
  children,
}: {
  title: string
  badges?: ReactNode
  details?: ReactNode
  /** The "Added by" line (AddedBy). */
  addedBy?: ReactNode
  /** Edit and Delete, left out for Read only people. */
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="rounded-panel bg-surface p-6">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.015em] break-words">{title}</h1>
            {badges}
          </div>
          {details && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-ink">{details}</div>
          )}
          {addedBy && <div className="mt-2">{addedBy}</div>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/** A small table inside a panel, such as an organization's contacts. */
export function MiniTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-b border-grid text-left text-xs text-muted-ink">
          {head.map((label, i) => (
            <th
              key={label || i}
              scope="col"
              className={cn('pb-2.5 font-medium', i > 0 && 'pl-3', label === '' && 'w-0')}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}
