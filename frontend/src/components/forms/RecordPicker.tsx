import { Check, ChevronsUpDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { useDialogElement } from './FormDialog'

export const MAX_MATCHES = 50

export type PickerOption = {
  id: number
  name: string
  /** A second line, such as a contact's organization. It's searched too. */
  hint?: string | null
}

/** The first 50 options whose name or hint contains the search, ignoring case. */
export function matchOptions(options: PickerOption[], search: string): PickerOption[] {
  const needle = search.trim().toLowerCase()
  const matches: PickerOption[] = []
  for (const option of options) {
    if (!needle || option.name.toLowerCase().includes(needle) || option.hint?.toLowerCase().includes(needle)) {
      matches.push(option)
      if (matches.length === MAX_MATCHES) break
    }
  }
  return matches
}

type Props = {
  id: string
  options: PickerOption[]
  value: number | null
  onChange: (id: number | null, option: PickerOption | null) => void
  /** Shown when nothing is chosen, such as "Choose a contact". */
  placeholder: string
  /** "Search contacts" */
  searchPlaceholder: string
  /** Adds a "None" option, for fields that can be left empty. */
  optional?: boolean
  invalid?: boolean
  describedBy?: string
}

/**
 * A searchable picker (spec 5.8). It filters with our own code and gives cmdk only the first 50
 * matches, so it stays quick with 2,000 contacts.
 */
export function RecordPicker({
  id,
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  optional,
  invalid,
  describedBy,
}: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const container = useDialogElement()
  const popupId = `${id}-popup`
  const selected = useMemo(() => options.find((option) => option.id === value) ?? null, [options, value])
  const matches = useMemo(() => (open ? matchOptions(options, search) : []), [open, options, search])

  function choose(option: PickerOption | null) {
    onChange(option?.id ?? null, option)
    setOpen(false)
    setSearch('')
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearch('')
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          // The popup exists only while open, so it's named only then (as ARIA asks of a combobox).
          aria-controls={open ? popupId : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            'flex h-[38px] w-full cursor-pointer items-center gap-2 rounded-control border border-field bg-white px-3 text-left text-sm outline-none',
            'focus-visible:border-cerulean focus-visible:outline-2 focus-visible:outline-cerulean aria-invalid:border-raspberry-ink',
          )}
        >
          <span className={cn('flex-1 truncate', !selected && 'text-muted-ink/80')}>
            {selected?.name ?? placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-ink" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={popupId}
        container={container}
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command shouldFilter={false} label={searchPlaceholder}>
          <CommandInput value={search} onValueChange={setSearch} placeholder={searchPlaceholder} />
          <CommandList className="scroll-thin">
            <CommandEmpty>No matches</CommandEmpty>
            <CommandGroup>
              {optional && !search.trim() && (
                <CommandItem value="none" onSelect={() => choose(null)}>
                  <Check className={cn('size-4', value === null ? 'opacity-100' : 'opacity-0')} aria-hidden />
                  <span className="text-muted-ink">None</span>
                </CommandItem>
              )}
              {matches.map((option) => (
                <CommandItem key={option.id} value={String(option.id)} onSelect={() => choose(option)}>
                  <Check className={cn('size-4', option.id === value ? 'opacity-100' : 'opacity-0')} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{option.name}</span>
                    {option.hint && <span className="block truncate text-xs text-muted-ink">{option.hint}</span>}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
