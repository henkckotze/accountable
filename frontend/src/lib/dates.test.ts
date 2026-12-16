import { describe, expect, test } from 'vitest'
import { addDays, parseDate, toDateString, todayString } from './dates'

describe('dates', () => {
  test('a YYYY-MM-DD date reads as that day in local time', () => {
    const d = parseDate('2026-12-15')
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 15, 0])
  })

  test("today's date string is the local date", () => {
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    expect(todayString()).toBe(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`)
  })

  test('adding days crosses months and years', () => {
    expect(addDays('2026-12-15', 30)).toBe('2027-01-14')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(toDateString(new Date(2026, 0, 2))).toBe('2026-01-02')
  })
})
