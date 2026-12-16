import { STAGE_COLORS, STAGE_NAMES } from '@/lib/deals'
import { formatMoney, formatPercent } from '@/lib/format'
import type { Dashboard } from '@/lib/types'
import { DashPanel, MarkTip } from './parts'

/**
 * Tapered bars for New to Won: the value that reached each stage in the last 12 months (concern 8),
 * and its share of the value at New. The bars are centred so the shape narrows like a funnel.
 */
export function FunnelPanel({ data }: { data: Dashboard }) {
  const atNew = data.funnel[0]?.value ?? 0
  const max = Math.max(1, ...data.funnel.map((row) => row.value))

  return (
    <DashPanel title="Sales funnel" sub="Value of deals that reached each stage, last 12 months">
      <table className="w-full table-fixed text-sm">
        <caption className="sr-only">The value that reached each stage, and its share of the value at New</caption>
        <colgroup>
          <col className="w-[104px]" />
          <col />
          <col className="w-[112px]" />
          <col className="w-[56px]" />
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th scope="col">Stage</th>
            <th scope="col">Bar</th>
            <th scope="col">Value</th>
            <th scope="col">Share of New</th>
          </tr>
        </thead>
        <tbody>
          {data.funnel.map((row) => {
            const share = atNew > 0 ? (row.value / atNew) * 100 : 0
            const name = STAGE_NAMES[row.stage]
            const tip = (
              <>
                <span className="font-semibold">{name}</span>: <span className="num">{formatMoney(row.value)}</span> (
                {formatPercent(share)} of the value at New)
              </>
            )
            return (
              <tr key={row.stage} data-stage={row.stage}>
                <th scope="row" className="py-[7px] pr-2 text-left font-medium">
                  {name}
                </th>
                <td className="px-2 py-[7px]">
                  <span aria-hidden className="flex justify-center">
                    <MarkTip tip={tip}>
                      <span
                        className="block h-8 min-w-1 rounded-[4px]"
                        style={{
                          width: `${Math.max((row.value / max) * 100, 1)}%`,
                          background: STAGE_COLORS[row.stage].solid,
                        }}
                      />
                    </MarkTip>
                  </span>
                </td>
                <td className="num px-2 text-right" data-figure="value">
                  {formatMoney(row.value)}
                </td>
                <td className="num pl-2 text-right text-muted-ink" data-figure="share">
                  {formatPercent(share)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </DashPanel>
  )
}
