// Pieces the dashboard's panels share: the panel itself, legend keys, the tooltip box, the chart
// axis's month ticks and the table that gives screen readers each chart's figures.

import { useId, type ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { axisMonth } from '@/lib/format'
import { cn } from '@/lib/utils'

/** The chart colours, as tokens from index.css, so they switch with the mode (spec 6, Colours and Charts). */
export const CHART = {
  revenue: 'var(--stage-won)',
  won: 'var(--stage-won)',
  lost: 'var(--stage-lost)',
  grid: 'var(--grid)',
  baseline: 'var(--baseline)',
  crosshair: 'var(--crosshair)',
  muted: 'var(--muted-ink)',
  /** The panel behind a chart, for the ring around a point. */
  panel: 'var(--surface)',
  mono: "'JetBrains Mono', ui-monospace, monospace",
  sans: "'Instrument Sans', system-ui, sans-serif",
}

/** A chart's least height. It never shrinks below this, so Recharts never measures an empty box (plan, Risk 6). */
export const CHART_HEIGHT = 280

type PanelProps = {
  title: string
  sub?: string
  /** Shown at the top right: a legend or a figure. */
  aside?: ReactNode
  children: ReactNode
  className?: string
}

export function DashPanel({ title, sub, aside, children, className }: PanelProps) {
  const heading = useId()
  return (
    <section aria-labelledby={heading} className={cn('flex min-w-0 flex-col rounded-panel bg-surface p-6', className)}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 id={heading} className="text-base leading-[1.3] font-semibold">
            {title}
          </h2>
          {sub && <p className="mt-0.5 text-xs text-muted-ink">{sub}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

/**
 * The box a chart draws in. It fills the rest of its panel, as in the mockup, so two charts side by
 * side end on the same line even when one panel's heading is taller.
 */
export function ChartBox({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex-1" style={{ minHeight: CHART_HEIGHT }}>
      <div className="absolute inset-0">{children}</div>
    </div>
  )
}

export function Legend({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-ink">{children}</div>
}

export function LegendKey({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
      {children}
    </span>
  )
}

/** The dark box every chart tooltip uses, matching the app's other tooltips. */
export function TipBox({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-control bg-midnight px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-float">
      {children}
    </div>
  )
}

/**
 * A tooltip on a plain shape (a bar part or a row's bar), shown at once as the charts' are. Its
 * content has nothing to click and ignores the pointer: the tooltip slides in from just below its
 * place, over an 8px bar, and would otherwise take the pointer off the bar and close itself.
 */
export function MarkTip({ tip, children }: { tip: ReactNode; children: ReactNode }) {
  return (
    <Tooltip delayDuration={0} disableHoverableContent>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent sideOffset={6} className="pointer-events-none">
        {tip}
      </TooltipContent>
    </Tooltip>
  )
}

type TickProps = { x?: number | string; y?: number | string; index?: number; payload?: { value: string } }

/** "Jan" over "2026" on the first tick and each January; the current month is "so far". */
export function MonthTick({ x = 0, y = 0, index = 0, payload, current }: TickProps & { current: string }) {
  if (!payload) return null
  const { tick, sub } = axisMonth(payload.value, index, payload.value === current)
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={12} textAnchor="middle" fill={CHART.muted} fontSize={12} fontFamily={CHART.sans}>
        {tick}
      </text>
      {sub && (
        <text dy={27} textAnchor="middle" fill={CHART.muted} fontSize={11} fontFamily={CHART.sans}>
          {sub}
        </text>
      )}
    </g>
  )
}

/** Each chart's figures as a table, for screen readers; the tooltips only add to what's here. */
export function ChartTable({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row[0]}>
            {row.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={i}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * A value axis with clean steps (1, 2, 2.5 or 5 times a power of ten) from 0 to just above `max`,
 * such as 0, 50K, 100K, 150K for 133,800. Counts and dollars use whole steps.
 */
export function niceScale(max: number, count = 4): { top: number; ticks: number[] } {
  const raw = Math.max(max, 1) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const multiple = [1, 2, 2.5, 5, 10].find((m) => m * power >= raw) ?? 10
  const step = Math.max(1, Math.ceil(multiple * power))
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let value = 0; value <= top; value += step) ticks.push(value)
  return { top, ticks }
}
