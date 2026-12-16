import { Calendar as CalendarIcon, X } from 'lucide-react'
import { useState } from 'react'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { parseDate, toDateString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDialogElement } from './FormDialog'

type Props = {
  id: string
  /** 'YYYY-MM-DD', or '' for no date. */
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Shows a button that clears the date. */
  clearable?: boolean
  /** Draws the field in the alert colour. Screen readers hear the message through `describedBy`. */
  invalid?: boolean
  /** The id of the message under the field. */
  describedBy?: string
  className?: string
}

/**
 * Opening the calendar focuses the day that is in its tab order: the chosen date, or today when
 * there's none, so the arrow keys start from there. Radix would focus the previous-month button.
 */
function focusDayInTabOrder(event: Event) {
  event.preventDefault()
  const calendar = event.currentTarget as HTMLElement
  calendar.querySelector<HTMLElement>('[role="grid"] button[tabindex="0"]')?.focus()
}

/** Shows "15 Dec 2026" and opens a calendar (spec 5.8). */
export function DateField({
  id,
  value,
  onChange,
  placeholder = 'Choose a date',
  clearable,
  invalid,
  describedBy,
  className,
}: Props) {
  const [open, setOpen] = useState(false)
  const container = useDialogElement()
  const selected = value ? parseDate(value) : undefined

  return (
    <div className={cn('relative', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            // A button can't be aria-invalid, so the message it's described by says what's wrong.
            data-invalid={invalid || undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex h-[38px] w-full cursor-pointer items-center gap-2 rounded-control border border-field bg-white px-3 text-left text-sm outline-none',
              'focus-visible:border-cerulean focus-visible:outline-2 focus-visible:outline-cerulean data-invalid:border-raspberry-ink',
              !value && 'text-muted-ink/80',
            )}
          >
            <CalendarIcon className="size-4 shrink-0 text-muted-ink" aria-hidden />
            <span className="flex-1 truncate">{value ? formatDate(value) : placeholder}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent container={container} align="start" className="w-auto p-0" onOpenAutoFocus={focusDayInTabOrder}>
          <Calendar
            mode="single"
            weekStartsOn={1}
            selected={selected}
            defaultMonth={selected}
            onSelect={(date) => {
              if (date) onChange(toDateString(date))
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
      {clearable && value && (
        <button
          type="button"
          aria-label="Clear the date"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 cursor-pointer place-items-center rounded-control text-muted-ink hover:bg-midnight/7 hover:text-midnight"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  )
}
