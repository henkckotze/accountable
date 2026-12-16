import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChartTable, MonthTick, niceScale } from './parts'

describe('niceScale', () => {
  it('steps from 0 to just above the top figure in clean steps (spec 6, Charts)', () => {
    expect(niceScale(133_800)).toEqual({ top: 150_000, ticks: [0, 50_000, 100_000, 150_000] })
    expect(niceScale(96_500)).toEqual({ top: 100_000, ticks: [0, 25_000, 50_000, 75_000, 100_000] })
    expect(niceScale(38)).toEqual({ top: 40, ticks: [0, 10, 20, 30, 40] })
    expect(niceScale(6)).toEqual({ top: 6, ticks: [0, 2, 4, 6] })
  })

  it('counts in whole steps, even for small figures', () => {
    expect(niceScale(3)).toEqual({ top: 3, ticks: [0, 1, 2, 3] })
    expect(niceScale(0)).toEqual({ top: 1, ticks: [0, 1] })
  })

  it('takes as many steps as asked for', () => {
    expect(niceScale(100, 2)).toEqual({ top: 100, ticks: [0, 50, 100] })
  })
})

describe('MonthTick', () => {
  const tick = (index: number, month: string, current = '2026-12') =>
    render(
      <svg>
        <MonthTick x={10} y={20} index={index} payload={{ value: month }} current={current} />
      </svg>,
    ).container.textContent

  it('shows the month, with the year on the first tick and on each January', () => {
    expect(tick(0, '2026-03')).toBe('Mar2026')
    expect(tick(4, '2027-01')).toBe('Jan2027')
    expect(tick(4, '2026-07')).toBe('Jul')
  })

  it('marks the current month "so far"', () => {
    expect(tick(11, '2026-12')).toBe('Decso far')
  })

  it('draws nothing without a month', () => {
    const { container } = render(
      <svg>
        <MonthTick current="2026-12" />
      </svg>,
    )
    expect(container.textContent).toBe('')
  })
})

describe('ChartTable', () => {
  it("gives screen readers a chart's figures, each row headed by its first cell", () => {
    render(<ChartTable caption="Deals won" head={['Month', 'Won']} rows={[['Nov 2026', '3']]} />)
    const table = screen.getByRole('table', { name: 'Deals won' })
    expect(table).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: 'Nov 2026' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: '3' })).toBeInTheDocument()
  })
})
