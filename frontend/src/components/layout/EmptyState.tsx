import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** A short sentence and, where it helps, the add button, such as "No deals yet." with "New deal". */
export function EmptyState({
  message,
  action,
  className,
}: {
  message: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center gap-4 px-6 py-12 text-center', className)}>
      <p className="text-muted-ink">{message}</p>
      {action}
    </div>
  )
}
