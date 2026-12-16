import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** A label, its control, and the message under it when the value is wrong. */
export function Field({
  label,
  htmlFor,
  error,
  children,
  className,
  hideLabel,
}: {
  label: ReactNode
  htmlFor: string
  error?: string
  children: ReactNode
  className?: string
  /** For screen readers only, where the control speaks for itself. */
  hideLabel?: boolean
}) {
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={htmlFor} className={cn('text-[13px] font-medium text-midnight', hideLabel && 'sr-only')}>
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} className="text-xs font-medium text-raspberry-ink">
          {error}
        </p>
      )}
    </div>
  )
}

/** Props that tie a control to its message, for screen readers. */
export function errorProps(id: string, error: string | undefined) {
  return error ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}
}
