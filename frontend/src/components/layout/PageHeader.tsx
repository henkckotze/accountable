import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Props = {
  title: ReactNode
  /** A line under the title, such as today's date. */
  subtitle?: ReactNode
  /** Shown beside the title, such as the number of records. */
  count?: ReactNode
  /** Figures or controls placed after the title. */
  children?: ReactNode
  /** The main button, at the right. */
  action?: ReactNode
  className?: string
}

export function PageHeader({ title, subtitle, count, children, action, className }: Props) {
  return (
    <div className={cn('mb-6 flex items-end gap-4', className)}>
      <div className="min-w-0">
        <h1 className="flex items-baseline gap-3 text-[28px] leading-[1.2] font-semibold tracking-[-0.015em]">
          <span className="truncate">{title}</span>
          {count != null && <span className="num text-base font-medium text-muted-ink">{count}</span>}
        </h1>
        {subtitle != null && <p className="mt-0.5 text-sm text-muted-ink">{subtitle}</p>}
      </div>
      {children}
      {action != null && <div className="ml-auto flex items-center gap-3">{action}</div>}
    </div>
  )
}
