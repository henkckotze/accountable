import { describe, expect, test } from 'vitest'
import {
  axisMonth,
  formatCount,
  formatDate,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
  formatMonth,
  formatPercent,
} from './format'

describe('formats (spec 4)', () => {
  test('dates read like 15 Dec 2026', () => {
    expect(formatDate('2026-12-15')).toBe('15 Dec 2026')
    expect(formatDate('2027-01-05')).toBe('5 Jan 2027')
  })

  test('a UTC time is shown in local time with the 24-hour clock', () => {
    // The tests run in Africa/Johannesburg (UTC+2), set in vite.config.ts.
    expect(formatDateTime('2026-12-15T12:30:00Z')).toBe('15 Dec 2026, 14:30')
    expect(formatDateTime('2026-12-15T22:05:00Z')).toBe('16 Dec 2026, 00:05')
  })

  test('months read like Dec 2026', () => {
    expect(formatMonth('2026-12')).toBe('Dec 2026')
    expect(formatMonth('2026-01-31')).toBe('Jan 2026')
  })

  test('axis months add the year on the first tick and on each January', () => {
    expect(axisMonth('2026-01', 0)).toEqual({ tick: 'Jan', sub: '2026' })
    expect(axisMonth('2026-02', 1)).toEqual({ tick: 'Feb', sub: '' })
    expect(axisMonth('2025-12', 0)).toEqual({ tick: 'Dec', sub: '2025' })
    expect(axisMonth('2026-01', 1)).toEqual({ tick: 'Jan', sub: '2026' })
    expect(axisMonth('2026-12', 11, true)).toEqual({ tick: 'Dec', sub: 'so far' })
  })

  test('money is whole dollars with the $ sign', () => {
    expect(formatMoney(12500)).toBe('$12,500')
    expect(formatMoney(0)).toBe('$0')
    expect(formatMoney(4073.5)).toBe('$4,074')
    expect(formatMoney(4073.49)).toBe('$4,073')
    expect(formatMoney(999999999)).toBe('$999,999,999')
  })

  test('chart axes shorten money', () => {
    expect(formatMoneyShort(250000)).toBe('$250K')
    expect(formatMoneyShort(1200000)).toBe('$1.2M')
    expect(formatMoneyShort(1500)).toBe('$1.5K')
    expect(formatMoneyShort(0)).toBe('$0')
    expect(formatMoneyShort(800)).toBe('$800')
  })

  test('percentages and counts', () => {
    expect(formatPercent(75)).toBe('75%')
    expect(formatPercent(66.666)).toBe('67%')
    expect(formatCount(1204)).toBe('1,204')
    expect(formatCount(0)).toBe('0')
  })
})
