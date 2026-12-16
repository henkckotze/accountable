import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type SegmentOption<T extends string> = { value: T; label: ReactNode; ariaLabel?: string }

type Props<T extends string> = {
  value: T
  onChange: (value: T) => void
  options: SegmentOption<T>[]
  label: string
  id?: string
  className?: string
  itemClassName?: string
}

/** One choice from a few, shown side by side: a pale track with the chosen option in white. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  id,
  className,
  itemClassName,
}: Props<T>) {
  return (
    <ToggleGroup.Root
      id={id}
      type="single"
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T) // clicking the chosen option again keeps it chosen
      }}
      className={cn('inline-flex w-fit flex-wrap gap-1 rounded-control bg-page p-1', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option.ariaLabel}
          className={cn(
            'inline-flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[6px] px-3 text-sm font-medium whitespace-nowrap text-muted-ink transition-colors duration-150',
            'hover:text-midnight focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cerulean',
            'data-[state=on]:bg-white data-[state=on]:text-midnight data-[state=on]:shadow-[0_1px_2px_rgba(7,59,76,0.12)]',
            itemClassName,
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
