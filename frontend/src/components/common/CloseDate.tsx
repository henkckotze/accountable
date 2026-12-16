import { todayString } from '@/lib/dates'
import { isLate } from '@/lib/deals'
import { formatDate } from '@/lib/format'
import type { Deal } from '@/lib/types'
import { LateLabel } from './badges'

/** A deal's close date; a late deal's is in the alert colour, with "Late" beside it. */
export function CloseDate({
  deal,
  today = todayString(),
}: {
  deal: Pick<Deal, 'stage' | 'close_date'>
  today?: string
}) {
  const late = isLate(deal.stage, deal.close_date, today)
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={late ? 'font-medium text-raspberry-ink' : undefined}>{formatDate(deal.close_date)}</span>
      {late && <LateLabel />}
    </span>
  )
}
