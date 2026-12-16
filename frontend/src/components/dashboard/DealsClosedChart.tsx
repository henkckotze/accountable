import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { formatCount, formatMonth } from '@/lib/format'
import type { Dashboard } from '@/lib/types'
import { CHART, ChartBox, ChartTable, DashPanel, Legend, LegendKey, MonthTick, niceScale, TipBox } from './parts'

type Row = { month: string; won: number; lost: number }

/** Deals won and lost each month for the last 12 months, as pairs of bars. */
export function DealsClosedChart({ data }: { data: Dashboard }) {
  const rows: Row[] = data.months.map((m) => ({ month: m.month, won: m.won, lost: m.lost }))
  const current = rows.at(-1)?.month ?? ''
  const scale = niceScale(Math.max(...rows.map((row) => Math.max(row.won, row.lost)), 1))
  // The month under the pointer stays bright and the others fade, so its pair reads as one.
  const [active, setActive] = useState<number | null>(null)
  const label = (row: Row) => `${formatMonth(row.month)}${row.month === current ? ' (so far)' : ''}`

  function Tip({ active: shown, payload }: TooltipContentProps) {
    const row = payload?.[0]?.payload as Row | undefined
    if (!shown || !row) return null
    return (
      <TipBox>
        <span className="font-semibold">{label(row)}</span>: {formatCount(row.won)} won, {formatCount(row.lost)} lost
      </TipBox>
    )
  }

  const opacity = (i: number) => (active === null || active === i ? 1 : 0.4)

  return (
    <DashPanel
      title="Deals closed"
      sub="Won and lost each month, last 12 months"
      aside={
        <Legend>
          <LegendKey color={CHART.won}>Won</LegendKey>
          <LegendKey color={CHART.lost}>Lost</LegendKey>
        </Legend>
      }
    >
      <ChartBox>
        <BarChart
          responsive
          data={rows}
          style={{ width: '100%', height: '100%' }}
          margin={{ top: 24, right: 12, bottom: 0, left: 0 }}
          barGap={2}
          title="Deals won and lost each month"
          onMouseMove={(state) =>
            setActive(state?.activeTooltipIndex == null ? null : Number(state.activeTooltipIndex))
          }
          onMouseLeave={() => setActive(null)}
        >
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis
            dataKey="month"
            interval={0}
            height={44}
            tickLine={false}
            axisLine={{ stroke: CHART.baseline }}
            tick={(props) => <MonthTick {...props} current={current} />}
          />
          <YAxis
            width={40}
            tickMargin={6}
            domain={[0, scale.top]}
            ticks={scale.ticks}
            interval={0}
            tickLine={false}
            axisLine={false}
            tick={{ fill: CHART.muted, fontSize: 12, fontFamily: CHART.mono }}
          />
          <Tooltip content={Tip} cursor={false} isAnimationActive={false} />
          <Bar
            dataKey="won"
            name="Won"
            fill={CHART.won}
            radius={[4, 4, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
          >
            {rows.map((row, i) => (
              <Cell key={row.month} fillOpacity={opacity(i)} />
            ))}
          </Bar>
          <Bar
            dataKey="lost"
            name="Lost"
            fill={CHART.lost}
            radius={[4, 4, 0, 0]}
            maxBarSize={14}
            isAnimationActive={false}
          >
            {rows.map((row, i) => (
              <Cell key={row.month} fillOpacity={opacity(i)} />
            ))}
          </Bar>
        </BarChart>
      </ChartBox>
      <ChartTable
        caption="Deals won and lost each month"
        head={['Month', 'Won', 'Lost']}
        rows={rows.map((row) => [label(row), formatCount(row.won), formatCount(row.lost)])}
      />
    </DashPanel>
  )
}
