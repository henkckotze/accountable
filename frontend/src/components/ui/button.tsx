import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { Slot } from 'radix-ui'

// Brand buttons (spec 6): the main button is Sea Green with Midnight text, others white or pale grey
// with ink text, and a button that deletes is in the alert colour with white text. Focus is a 2px ring.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control text-sm font-semibold whitespace-nowrap transition-colors duration-150 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-sea-green text-midnight hover:bg-sea-green-hover',
        destructive: 'bg-alert text-white hover:bg-alert-hover',
        outline: 'bg-surface text-ink ring-1 ring-field ring-inset hover:bg-page',
        secondary: 'bg-surface text-ink hover:bg-surface-hover',
        quiet: 'bg-page text-ink hover:bg-quiet',
        ghost: 'text-ink hover:bg-ink/7',
        icon: 'text-muted-ink hover:bg-ink/7 hover:text-ink',
        link: 'h-auto px-0 font-medium text-cerulean-ink underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-[38px] px-4',
        sm: 'h-8 gap-1.5 px-3 has-[>svg]:px-2.5',
        xs: "h-6 gap-1 px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        icon: 'size-7',
        'icon-sm': "size-6 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  type,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : 'button'

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? type : (type ?? 'button')}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
