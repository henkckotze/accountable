import { Input } from '@/components/ui/input'
import { DateField } from './DateField'

type Props = {
  id: string
  date: string
  time: string
  onDateChange: (value: string) => void
  onTimeChange: (value: string) => void
  dateInvalid?: boolean
  timeInvalid?: boolean
  describedBy?: string
}

/** A calendar for the date and a text field for the time ("14:30"), as the Happened field needs. */
export function DateTimeField({
  id,
  date,
  time,
  onDateChange,
  onTimeChange,
  dateInvalid,
  timeInvalid,
  describedBy,
}: Props) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
      <DateField id={id} value={date} onChange={onDateChange} invalid={dateInvalid} describedBy={describedBy} />
      <Input
        id={`${id}-time`}
        aria-label="Time"
        inputMode="numeric"
        placeholder="14:30"
        value={time}
        onChange={(event) => onTimeChange(event.target.value)}
        aria-invalid={timeInvalid || undefined}
        aria-describedby={describedBy}
        className="num"
      />
    </div>
  )
}
