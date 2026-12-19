import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/**
 * A small icon button, such as Edit or Delete, named for screen readers and with a tooltip. A disabled
 * one can't be pressed but still takes the pointer and the focus (aria-disabled, not disabled), so its
 * tooltip can say why.
 */
export function IconAction({
  label,
  tip,
  onClick,
  disabled = false,
  children,
  className,
}: {
  label: string
  tip: string
  onClick: () => void
  disabled?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="icon"
          size="icon"
          aria-label={label}
          aria-disabled={disabled || undefined}
          onClick={disabled ? undefined : onClick}
          className={cn(
            disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted-ink',
            className,
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  )
}
