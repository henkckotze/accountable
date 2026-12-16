import { Link } from 'react-router'
import { StageBadge } from '@/components/common/badges'
import { CloseDate } from '@/components/common/CloseDate'
import { formatMoney } from '@/lib/format'
import type { Deal } from '@/lib/types'
import { MiniTable } from './parts'

/** A record's deals: name, stage, value and close date. */
export function DealRows({ deals }: { deals: Pick<Deal, 'id' | 'name' | 'stage' | 'value' | 'close_date'>[] }) {
  return (
    <MiniTable head={['Name', 'Stage', 'Value', 'Close date']}>
      {deals.map((deal) => (
        <tr key={deal.id} className="border-b border-grid last:border-b-0">
          <td className="py-2.5">
            <Link to={`/deals/${deal.id}`} className="font-medium">
              {deal.name}
            </Link>
          </td>
          <td className="py-2.5 pl-3">
            <StageBadge stage={deal.stage} />
          </td>
          <td className="num py-2.5 pl-3">{formatMoney(deal.value)}</td>
          <td className="py-2.5 pl-3">
            <CloseDate deal={deal} />
          </td>
        </tr>
      ))}
    </MiniTable>
  )
}
