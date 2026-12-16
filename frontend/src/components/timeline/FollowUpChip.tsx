import { toast } from 'sonner'
import { LateLabel } from '@/components/common/badges'
import { Checkbox } from '@/components/ui/checkbox'
import { followUpState } from '@/lib/followups'
import { formatDate } from '@/lib/format'
import { useUpdateActivity } from '@/lib/queries'
import type { Activity } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * An activity's follow-up: its date and a checkbox to mark it done (spec 5.9). An overdue date turns
 * to the alert colour with "Overdue" beside it; a done one reads "Done". Unticking it undoes Done.
 */
export function FollowUpChip({
  activity,
  today,
  className,
}: {
  activity: Activity
  today: string
  className?: string
}) {
  const update = useUpdateActivity()
  if (!activity.follow_up_date) return null

  const date = formatDate(activity.follow_up_date)
  // A change shows at once, while it saves. The save stays pending until the timeline has reloaded,
  // so the tick never flickers back; if the save fails, the activity's own value shows again.
  const savingDone = update.isPending ? update.variables.input.follow_up_done : undefined
  const done = savingDone ?? activity.follow_up_done
  const state = followUpState(activity.follow_up_date, done, today)

  function change(next: boolean) {
    update.mutate(
      { id: activity.id, input: { follow_up_done: next } },
      { onError: () => toast.error("Couldn't save the activity. Try again.") },
    )
  }

  return (
    <label
      className={cn(
        'inline-flex w-fit cursor-pointer items-center gap-2 rounded-full bg-page py-1 pr-3 pl-2 text-xs',
        className,
      )}
    >
      <Checkbox
        checked={done}
        onCheckedChange={(checked) => change(checked === true)}
        aria-label={`Follow-up on ${date} done`}
      />
      {state === 'done' ? (
        <span className="text-muted-ink">Done</span>
      ) : (
        <>
          <span className={cn('font-medium', state === 'overdue' && 'text-raspberry-ink')}>Follow up {date}</span>
          {state === 'overdue' && <LateLabel>Overdue</LateLabel>}
        </>
      )}
    </label>
  )
}
