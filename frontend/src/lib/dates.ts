// Dates travel as 'YYYY-MM-DD' strings and are compared as strings. They're read as local dates:
// never new Date('2026-12-15'), which JavaScript reads as midnight UTC, a day early west of London.

import { addDays as addDaysToDate, format } from 'date-fns'

/** Reads 'YYYY-MM-DD' as that day in local time. */
export function parseDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** A Date as 'YYYY-MM-DD', using its local date. */
export function toDateString(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Today's date on this computer as 'YYYY-MM-DD'. */
export function todayString(): string {
  return toDateString(new Date())
}

export function addDays(value: string, days: number): string {
  return toDateString(addDaysToDate(parseDate(value), days))
}
