import { Pencil, Trash2 } from 'lucide-react'
import { memo } from 'react'
import { Link } from 'react-router'
import { EntryMark } from '@/components/common/ActivityIcon'
import { IconAction } from '@/components/common/IconAction'
import { ACTIVITY_NAMES } from '@/lib/activities'
import { formatDateTime } from '@/lib/format'
import { personName } from '@/lib/people'
import { appEntryText, timelineLabel, type TimelinePlace } from '@/lib/timelineLabel'
import type { Activity, TimelineEntry as Entry } from '@/lib/types'
import { FollowUpChip } from './FollowUpChip'

type Props = {
  entry: Entry
  place: TimelinePlace
  today: string
  /** Left out for Read only people, with onDelete: the entry has no Edit or Delete. */
  onEdit?: (activity: Activity) => void
  onDelete?: (activity: Activity) => void
}

/** When it happened, who logged it if it's an activity, and the record it belongs to where that isn't
 * the page's own. */
function When({ entry, place }: { entry: Entry; place: TimelinePlace }) {
  const label = timelineLabel(entry, place)
  const loggedBy = entry.activity?.created_by
  return (
    <>
      <time dateTime={entry.occurred_at}>{formatDateTime(entry.occurred_at)}</time>
      {loggedBy && (
        <>
          <span aria-hidden>·</span>
          <span>Logged by {personName(loggedBy)}</span>
        </>
      )}
      {label && (
        <>
          <span aria-hidden>·</span>
          <Link to={label.href} className="font-medium text-cerulean-ink hover:underline">
            {label.text}
          </Link>
        </>
      )}
    </>
  )
}

/** One entry: an activity, or a smaller entry the app recorded (spec 5.9). */
export const TimelineEntry = memo(function TimelineEntry({ entry, place, today, onEdit, onDelete }: Props) {
  const activity = entry.activity
  if (entry.kind !== 'activity' || !activity) {
    return (
      <li className="flex gap-3 py-2.5" data-entry={entry.key}>
        <EntryMark stage={entry.to_stage} customer={entry.kind === 'became_customer'} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted-ink">{appEntryText(entry)}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-ink">
            <When entry={entry} place={place} />
          </p>
        </div>
      </li>
    )
  }

  const name = ACTIVITY_NAMES[activity.type].toLowerCase()
  return (
    <li className="group flex gap-3 py-3" data-entry={entry.key}>
      <EntryMark type={activity.type} />
      <div className="min-w-0 flex-1">
        <p className="text-sm break-words whitespace-pre-wrap">
          <span className="sr-only">{ACTIVITY_NAMES[activity.type]}: </span>
          {activity.description}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-ink">
          <When entry={entry} place={place} />
        </p>
        {activity.follow_up_date && <FollowUpChip activity={activity} today={today} className="mt-2" />}
      </div>
      {/* Edit and Delete appear on hover and on keyboard focus. */}
      {onEdit && onDelete && (
        <div className="-mt-0.5 flex shrink-0 gap-0.5 self-start opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
          <IconAction label={`Edit this ${name}`} tip="Edit" onClick={() => onEdit(activity)}>
            <Pencil />
          </IconAction>
          <IconAction label={`Delete this ${name}`} tip="Delete" onClick={() => onDelete(activity)}>
            <Trash2 />
          </IconAction>
        </div>
      )}
    </li>
  )
})
