import { forwardRef, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props = Omit<ComponentProps<'input'>, 'type'>

/** A value field with a $ before the number (spec 5.8). */
export const MoneyInput = forwardRef<HTMLInputElement, Props>(function MoneyInput({ className, ...props }, ref) {
  return (
    <div className="relative">
      <span
        aria-hidden
        className="num pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-ink"
      >
        $
      </span>
      <Input ref={ref} inputMode="numeric" autoComplete="off" className={cn('num pl-7', className)} {...props} />
    </div>
  )
})

/** A probability field with a % after the number (spec 5.8). */
export const PercentInput = forwardRef<HTMLInputElement, Props>(function PercentInput({ className, ...props }, ref) {
  return (
    <div className="relative">
      <Input ref={ref} inputMode="numeric" autoComplete="off" className={cn('num pr-8', className)} {...props} />
      <span
        aria-hidden
        className="num pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-ink"
      >
        %
      </span>
    </div>
  )
})
