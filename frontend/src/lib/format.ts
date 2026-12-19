// The formats in spec 4. Only the frontend rounds: the API sends exact amounts.

import { format } from 'date-fns'
import { parseDate } from './dates'

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

/** "15 Dec 2026" from 'YYYY-MM-DD'. */
export function formatDate(value: string): string {
  return format(parseDate(value), 'd MMM yyyy')
}

/** "15 Dec 2026", the day in local time of an ISO time such as '2026-12-15T12:30:00Z'. */
export function formatDayOf(value: string): string {
  return format(new Date(value), 'd MMM yyyy')
}

/** "15 Dec 2026, 14:30" in local time, from an ISO time such as '2026-12-15T12:30:00Z'. */
export function formatDateTime(value: string): string {
  return format(new Date(value), 'd MMM yyyy, HH:mm')
}

/** "Dec 2026" from 'YYYY-MM' or 'YYYY-MM-DD'. */
export function formatMonth(value: string): string {
  return format(parseDate(value.length === 7 ? `${value}-01` : value), 'MMM yyyy')
}

/**
 * A month's label on a chart axis: "Dec", with the year under the first tick and under each January.
 * The current month is marked "so far" where there's no year to show.
 */
export function axisMonth(value: string, index: number, current = false): { tick: string; sub: string } {
  const date = parseDate(value.length === 7 ? `${value}-01` : value)
  const tick = format(date, 'MMM')
  if (index === 0 || date.getMonth() === 0) return { tick, sub: format(date, 'yyyy') }
  return { tick, sub: current ? 'so far' : '' }
}

/** "$12,500": whole dollars, always with the $ sign. */
export function formatMoney(amount: number): string {
  return `$${whole.format(roundHalfUp(amount))}`
}

/** "$250K" or "$1.2M", for chart axes. */
export function formatMoneyShort(amount: number): string {
  const n = Math.abs(amount)
  const sign = amount < 0 ? '-' : ''
  if (n >= 1e6) return `${sign}$${trim(n / 1e6)}M`
  if (n >= 1e3) return `${sign}$${trim(n / 1e3)}K`
  return `${sign}$${roundHalfUp(n)}`
}

/** "75%" from a percentage such as 75 or 74.6. */
export function formatPercent(value: number): string {
  return `${roundHalfUp(value)}%`
}

/** "1,204". */
export function formatCount(value: number): string {
  return whole.format(value)
}

/** Rounds .5 up for positive amounts and away from zero for negative ones, the same on every system. */
export function roundHalfUp(value: number): number {
  return Math.sign(value) * Math.round(Math.abs(value))
}

function trim(value: number): string {
  return String(Number(value.toFixed(1)))
}
