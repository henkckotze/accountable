import type { ReactNode } from 'react'
import { OPEN_STAGES, STAGE_COLORS, STAGE_NAMES } from '@/lib/deals'
import { formatCount, formatMoney, formatPercent } from '@/lib/format'
import type { Dashboard } from '@/lib/types'
import { CHART, MarkTip } from './parts'

type TileProps = {
  label: string
  /** Beside the label, such as "Last 12 months". */
  aside?: string
  value: string
  visual: ReactNode
  note: string
}

function Tile({ label, aside, value, visual, note }: TileProps) {
  return (
    <div role="group" aria-label={label} className="flex min-w-0 flex-col rounded-panel bg-surface px-6 py-[22px]">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-semibold">{label}</h2>
        {aside && <span className="text-xs text-muted-ink">{aside}</span>}
      </div>
      <p className="num mt-2.5 text-[32px] leading-[1.1] font-medium tracking-[-0.03em]" data-figure="value">
        {value}
      </p>
      <div className="mt-3.5 mb-2.5 flex h-[30px] items-center">{visual}</div>
      <p className="text-[13px] text-muted-ink" data-figure="note">
        {note}
      </p>
    </div>
  )
}

/** Revenue won each month as a line, ending in a hollow dot for the month so far. */
function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values)
  const y = (v: number) => 4 + 22 * (1 - v / max)
  const x = (i: number) => (values.length > 1 ? (100 * i) / (values.length - 1) : 50)
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`).join('')
  const last = values.at(-1) ?? 0
  return (
    <div aria-hidden className="relative h-[30px] w-full">
      {/* Stretched to the tile's width; the stroke keeps its 2px. */}
      <svg
        className="absolute inset-y-0 right-1 left-1 h-full w-[calc(100%-8px)] overflow-visible"
        viewBox="0 0 100 30"
        preserveAspectRatio="none"
      >
        <path
          d={path}
          fill="none"
          stroke={CHART.revenue}
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="absolute size-[9px] -translate-1/2 rounded-full border-2 bg-surface"
        style={{ left: 'calc(100% - 4px)', top: `${(y(last) / 30) * 100}%`, borderColor: CHART.revenue }}
      />
    </div>
  )
}

type Part = { key: string; value: number; color: string; tip: string }

/** One whole split into parts, 8px tall with 2px gaps (dataviz: the thin segmented bar). */
function SegmentedBar({ parts, label, tip }: { parts: Part[]; label: string; tip?: string }) {
  const shown = parts.filter((part) => part.value > 0)
  const bar = (
    <div role="img" aria-label={label} className="flex h-2 w-full gap-[2px]">
      {shown.length === 0 && <span className="h-full w-full rounded-full bg-grid" />}
      {shown.map((part) =>
        tip ? (
          <span
            key={part.key}
            className="h-full min-w-1 rounded-full"
            style={{ flex: part.value, background: part.color }}
          />
        ) : (
          <MarkTip key={part.key} tip={part.tip}>
            <span className="h-full min-w-1 rounded-full" style={{ flex: part.value, background: part.color }} />
          </MarkTip>
        ),
      )}
    </div>
  )
  return tip ? <MarkTip tip={tip}>{bar}</MarkTip> : bar
}

/** The four figure tiles (spec 5.3). Every figure comes from the API; this only rounds and formats. */
export function StatTiles({ data }: { data: Dashboard }) {
  const open = data.open_totals
  const share = open.value > 0 ? (open.expected / open.value) * 100 : 0
  const closed = data.won_count + data.lost_count
  const winRate = closed > 0 ? (data.won_count / closed) * 100 : null
  const byStage = new Map(data.open_by_stage.map((row) => [row.stage, row]))
  const stageParts: Part[] = OPEN_STAGES.map((stage) => {
    const value = byStage.get(stage)?.value ?? 0
    return { key: stage, value, color: STAGE_COLORS[stage].solid, tip: `${STAGE_NAMES[stage]}: ${formatMoney(value)}` }
  })
  const deals = (n: number) => `${formatCount(n)} ${n === 1 ? 'deal' : 'deals'}`
  const winNote = `${formatCount(data.won_count)} won, ${formatCount(data.lost_count)} lost`

  return (
    <section aria-label="Figures" className="grid grid-cols-4 gap-6">
      <Tile
        label="Revenue won"
        aside="Last 12 months"
        value={formatMoney(data.revenue_won)}
        visual={<Sparkline values={data.months.map((m) => m.revenue_won)} />}
        note={`From ${deals(data.won_count)} won`}
      />
      <Tile
        label="Open pipeline"
        value={formatMoney(open.value)}
        visual={<SegmentedBar parts={stageParts} label={stageParts.map((p) => p.tip).join(', ')} />}
        note={`${formatCount(open.count)} open ${open.count === 1 ? 'deal' : 'deals'}`}
      />
      <Tile
        label="Expected revenue"
        aside={`${formatPercent(share)} of open value`}
        value={formatMoney(open.expected)}
        visual={
          <div
            role="img"
            aria-label={`${formatPercent(share)} of open value`}
            className="relative h-2 w-full rounded-full bg-grid"
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full bg-strong"
              style={{ width: `${Math.min(share, 100)}%` }}
            />
          </div>
        }
        note="Weighted by probability of close"
      />
      <Tile
        label="Win rate"
        aside="Last 12 months"
        value={winRate === null ? 'None closed' : formatPercent(winRate)}
        visual={
          <SegmentedBar
            label={winNote}
            tip={winNote}
            parts={[
              { key: 'won', value: data.won_count, color: CHART.won, tip: '' },
              { key: 'lost', value: data.lost_count, color: CHART.lost, tip: '' },
            ]}
          />
        }
        note={winNote}
      />
    </section>
  )
}
