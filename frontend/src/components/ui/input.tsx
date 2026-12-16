import * as React from 'react'
import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-[38px] w-full min-w-0 rounded-control border border-field bg-white px-3 py-1 text-sm text-midnight transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-ink/70 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-cerulean focus-visible:border-cerulean',
        'aria-invalid:border-raspberry-ink',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
