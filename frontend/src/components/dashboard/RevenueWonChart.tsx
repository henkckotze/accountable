import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { formatCount, formatMoney, formatMoneyShort, formatMonth } from '@/lib/format'
import type { Dashboard } from '@/lib/types'
import { CHART, ChartBox, ChartTable, DashPanel, MonthTick, niceScale, TipBox } from './parts'

type Row = { month: string; revenue: number; won: number }

function deals(n: number) {
  return `${formatCount(n)} ${n === 1 ? 'deal' : 'deals'}`
}

/** "Nov 2026: $84,000 from 3 deals" (spec 5.3), with "(so far)" for the current month. */
export function revenueTip(row: Row, current: boolean) {
  return {
    month: `${formatMonth(row.month)}${current ? ' (so far)' : ''}`,
    money: formatMoney(row.revenue),
    from: `from ${deals(row.won)}`,
  }
}

/** A point on the line: filled, with a ring in the panel's colour; hollow for the month so far. */
function Point({
  cx,
  cy,
  index,
  current,
  month,
}: {
  cx?: number
  cy?: number
  index?: number
  current: boolean
  month: string
}) {
  if (cx == null || cy == null) return null
  return (
    <circle
      key={index}
      data-month={month}
      cx={cx}
      cy={cy}
      r={4}
      fill={current ? CHART.panel : CHART.revenue}
      stroke={current ? CHART.revenue : CHART.panel}
      strokeWidth={2}
    />
  )
}

/** Revenue won each month for the last 12 months, with the 12-month total at the top right. */
export function RevenueWonChart({ data }: { data: Dashboard }) {
  const fill = useId().replace(/:/g, '')
  const rows: Row[] = data.months.map((m) => ({ month: m.month, revenue: m.revenue_won, won: m.won }))
  const current = rows.at(-1)?.month ?? ''
  const scale = niceScale(Math.max(1000, ...rows.map((row) => row.revenue)))

  function Tip({ active, payload }: TooltipContentProps) {
    const row = payload?.[0]?.payload as Row | undefined
    if (!active || !row) return null
    const tip = revenueTip(row, row.month === current)
    return (
      <TipBox>
        <span className="font-semibold">{tip.month}</span>: <span className="num font-semibold">{tip.money}</span>{' '}
        {tip.from}
      </TipBox>
    )
  }

  return (
    <DashPanel
      title="Revenue won"
      sub="Each month, last 12 months"
      aside={
        <div className="text-right">
          <p className="num text-lg leading-[1.45] font-semibold" data-figure="total">
            {formatMoney(data.revenue_won)}
          </p>
          <p className="mt-0.5 text-xs text-muted-ink">in total</p>
        </div>
      }
    >
      <ChartBox>
        <AreaChart
          responsive
          data={rows}
          style={{ width: '100%', height: '100%' }}
          margin={{ top: 24, right: 12, bottom: 0, left: 0 }}
          title="Revenue won each month"
        >
          <defs>
            {/* The one gradient the spec allows: a faint fill under the revenue line. */}
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={CHART.revenue} stopOpacity={0.22} />
              <stop offset="1" stopColor={CHART.revenue} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={CHART.grid} />
          <XAxis
            dataKey="month"
            interval={0}
            height={44}
            padding={{ left: 24, right: 24 }}
            tickLine={false}
            axisLine={{ stroke: CHART.baseline }}
            tick={(props) => <MonthTick {...props} current={current} />}
          />
          <YAxis
            width={56}
            tickMargin={6}
            domain={[0, scale.top]}
            ticks={scale.ticks}
            interval={0}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatMoneyShort(value)}
            tick={{ fill: CHART.muted, fontSize: 12, fontFamily: CHART.mono }}
          />
          <Tooltip content={Tip} cursor={{ stroke: CHART.crosshair, strokeWidth: 1 }} isAnimationActive={false} />
          <Area
            type="linear"
            dataKey="revenue"
            name="Revenue won"
            stroke={CHART.revenue}
            strokeWidth={2}
            fill={`url(#${fill})`}
            isAnimationActive={false}
            dot={(props) => (
              <Point {...props} current={props.payload?.month === current} month={props.payload?.month ?? ''} />
            )}
            activeDot={{ r: 5, fill: CHART.revenue, stroke: CHART.panel, strokeWidth: 2 }}
          />
        </AreaChart>
      </ChartBox>
      <ChartTable
        caption="Revenue won each month"
        head={['Month', 'Revenue won', 'Deals won']}
        rows={rows.map((row) => [
          revenueTip(row, row.month === current).month,
          formatMoney(row.revenue),
          formatCount(row.won),
        ])}
      />
    </DashPanel>
  )
}
