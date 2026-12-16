import { StageDot } from '@/components/common/badges'
import { OPEN_STAGES, STAGE_COLORS, STAGE_NAMES } from '@/lib/deals'
import { formatCount, formatMoney } from '@/lib/format'
import type { Dashboard } from '@/lib/types'
import { DashPanel, Legend, LegendKey, MarkTip } from './parts'

const NUM = 'num px-2 text-right'

/**
 * One row for each open stage: deals, value and expected revenue, with a pale bar for the value and
 * a solid one inside it for the expected revenue, and the totals at the bottom (spec 5.3).
 */
export function OpenPipelinePanel({ data }: { data: Dashboard }) {
  const byStage = new Map(data.open_by_stage.map((row) => [row.stage, row]))
  const rows = OPEN_STAGES.map((stage) => byStage.get(stage) ?? { stage, count: 0, value: 0, expected: 0 })
  const max = Math.max(1, ...rows.map((row) => row.value))
  const totals = data.open_totals

  return (
    <DashPanel
      title="Open pipeline"
      sub="Value and expected revenue of the deals still open, by stage"
      aside={
        <Legend>
          <LegendKey color={STAGE_COLORS.negotiation.pale}>Value</LegendKey>
          <LegendKey color={STAGE_COLORS.negotiation.solid}>Expected revenue</LegendKey>
        </Legend>
      }
    >
      <table className="w-full table-fixed text-sm">
        <colgroup>
          <col className="w-[146px]" />
          <col className="w-[52px]" />
          <col />
          <col className="w-[116px]" />
          <col className="w-[108px]" />
        </colgroup>
        <thead>
          <tr className="text-left text-xs text-muted-ink">
            <th scope="col" className="pr-2 py-[11px] font-normal">
              Stage
            </th>
            <th scope="col" className="px-2 py-[11px] text-right font-normal">
              Deals
            </th>
            <th scope="col" className="px-2 py-[11px]">
              <span className="sr-only">Bar</span>
            </th>
            <th scope="col" className="px-2 py-[11px] text-right font-normal">
              Value
            </th>
            <th scope="col" className="py-[11px] pl-2 text-right font-normal">
              Expected
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const color = STAGE_COLORS[row.stage]
            const name = STAGE_NAMES[row.stage]
            const tip = (
              <span className="grid gap-0.5">
                <span className="font-semibold">
                  {name}: {formatCount(row.count)} {row.count === 1 ? 'deal' : 'deals'}
                </span>
                <span>
                  <span className="num">{formatMoney(row.value)}</span> value
                </span>
                <span>
                  <span className="num">{formatMoney(row.expected)}</span> expected revenue
                </span>
              </span>
            )
            return (
              <tr key={row.stage} data-stage={row.stage} className="border-grid not-first:border-t">
                <th scope="row" className="py-[11px] pr-2 text-left font-medium">
                  <span className="flex items-center gap-2">
                    <StageDot stage={row.stage} />
                    {name}
                  </span>
                </th>
                <td className={NUM} data-figure="count">
                  {formatCount(row.count)}
                </td>
                <td className="px-2 py-[11px]">
                  <MarkTip tip={tip}>
                    <span aria-hidden className="block h-[26px]">
                      <span
                        className="relative block h-full min-w-1 rounded-[4px]"
                        style={{ width: `${(row.value / max) * 100}%`, background: color.pale }}
                      >
                        <span
                          className="absolute inset-y-0 left-0 rounded-[4px]"
                          style={{
                            width: `${row.value > 0 ? (row.expected / row.value) * 100 : 0}%`,
                            background: color.solid,
                          }}
                        />
                      </span>
                    </span>
                  </MarkTip>
                </td>
                <td className={NUM} data-figure="value">
                  {formatMoney(row.value)}
                </td>
                <td className="num pl-2 text-right" data-figure="expected">
                  {formatMoney(row.expected)}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr data-stage="total" className="border-t border-grid font-semibold">
            <th scope="row" className="py-[11px] pr-2 text-left font-semibold">
              All open stages
            </th>
            <td className={`${NUM} py-[11px]`} data-figure="count">
              {formatCount(totals.count)}
            </td>
            <td />
            <td className={`${NUM} py-[11px]`} data-figure="value">
              {formatMoney(totals.value)}
            </td>
            <td className="num py-[11px] pl-2 text-right" data-figure="expected">
              {formatMoney(totals.expected)}
            </td>
          </tr>
        </tfoot>
      </table>
    </DashPanel>
  )
}
