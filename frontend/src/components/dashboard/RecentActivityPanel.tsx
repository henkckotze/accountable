import { Link } from 'react-router'
import { EntryMark } from '@/components/common/ActivityIcon'
import { ACTIVITY_NAMES } from '@/lib/activities'
import { formatDateTime } from '@/lib/format'
import { personName } from '@/lib/people'
import { appEntryText } from '@/lib/timelineLabel'
import type { TimelineEntry } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DashPanel } from './parts'

/** The record an entry belongs to: its deal, or its contact. */
function related(entry: TimelineEntry) {
  if (entry.deal) return { href: `/deals/${entry.deal.id}`, name: entry.deal.name }
  if (entry.contact) return { href: `/contacts/${entry.contact.id}`, name: entry.contact.name }
  return null
}

/** The 10 newest timeline entries across the app, including stage changes and new customers (spec 5.3). */
export function RecentActivityPanel({ entries }: { entries: TimelineEntry[] }) {
  return (
    <DashPanel title="Recent activity">
      {entries.length === 0 ? (
        <p className="text-sm text-muted-ink">No activity yet.</p>
      ) : (
        <ol aria-label="Recent activity entries">
          {entries.map((entry) => {
            const activity = entry.activity
            const app = entry.kind !== 'activity' || !activity
            const record = related(entry)
            return (
              <li
                key={entry.key}
                className="grid grid-cols-[28px_minmax(0,1fr)] items-start gap-3 border-grid py-[9px] [&+&]:border-t"
              >
                <EntryMark
                  type={activity?.type}
                  stage={entry.kind === 'stage_changed' ? entry.to_stage : null}
                  customer={entry.kind === 'became_customer'}
                />
                <div className="min-w-0">
                  <p className={cn('truncate', app ? 'text-[13px] text-muted-ink' : 'text-sm')}>
                    {activity && <span className="sr-only">{ACTIVITY_NAMES[activity.type]}: </span>}
                    {activity ? activity.description : appEntryText(entry)}
                  </p>
                  <p className="flex gap-1.5 text-xs whitespace-nowrap text-muted-ink">
                    {record && (
                      <>
                        <Link to={record.href} className="truncate text-cerulean-ink hover:underline">
                          {record.name}
                        </Link>
                        <span aria-hidden>·</span>
                      </>
                    )}
                    {activity?.created_by && (
                      <>
                        <span className="truncate">{personName(activity.created_by)}</span>
                        <span aria-hidden>·</span>
                      </>
                    )}
                    <time dateTime={entry.occurred_at}>{formatDateTime(entry.occurred_at)}</time>
                  </p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </DashPanel>
  )
}
