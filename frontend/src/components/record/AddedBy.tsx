import { toDateString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { personName } from '@/lib/people'
import type { WhoAdded } from '@/lib/types'

type Props = Partial<WhoAdded> & { created_at: string; updated_at: string }

/** "3 Dec 2026": the day of an ISO time on this computer. */
const day = (time: string) => formatDate(toDateString(new Date(time)))

/**
 * "Added by Maya Ortiz on 3 Dec 2026.", then "Last changed by Sam Patel on 15 Dec 2026." once the record
 * has been changed (common.md, Who added and changed a record). Nothing for a record from before sign-in.
 */
export function AddedBy({ created_by, updated_by, created_at, updated_at }: Props) {
  if (!created_by) return null
  const changed = updated_by && Date.parse(updated_at) > Date.parse(created_at)
  return (
    <p className="text-xs text-muted-ink">
      Added by {personName(created_by)} on {day(created_at)}.
      {changed && ` Last changed by ${personName(updated_by)} on ${day(updated_at)}.`}
    </p>
  )
}
