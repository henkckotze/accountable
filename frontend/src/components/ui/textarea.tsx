import * as React from 'react'
import { cn } from '@/lib/utils'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-20 w-full rounded-control border border-field bg-white px-3 py-2 text-sm text-midnight transition-[color,box-shadow] outline-none placeholder:text-muted-ink/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-cerulean focus-visible:border-cerulean disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-raspberry-ink',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
