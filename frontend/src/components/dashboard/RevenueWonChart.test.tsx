import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dashboard } from '@/lib/types'
import { makeDashboard, renderWithApp } from '@/test/render'
import { RevenueWonChart } from './RevenueWonChart'

const won: Record<string, { revenue_won: number; won: number }> = {
  '2026-11': { revenue_won: 84_000, won: 3 },
  '2026-12': { revenue_won: 12_500, won: 1 },
}
const data: Dashboard = makeDashboard({
  revenue_won: 96_500,
  won_count: 4,
  months: makeDashboard().months.map((m) => ({ ...m, ...won[m.month] })),
})

// The chart is 600px wide: the months' points are 44px apart, from x=80 (Jan) to x=564 (Dec).
const NOVEMBER = 520
const DECEMBER = 564

function setup() {
  renderWithApp(<RevenueWonChart data={data} />)
  return screen.getByRole('application', { name: 'Revenue won each month' })
}

function hover(chart: Element, x: number) {
  fireEvent.mouseMove(chart, { clientX: x, clientY: 120 })
}

function leave(chart: Element) {
  fireEvent.mouseOut(chart, { relatedTarget: document.body })
}

/** The element that reads exactly `text`, however many parts it's split into. */
const wholeText = (text: string) => (_: string, element: Element | null) =>
  element?.textContent === text && element.parentElement?.textContent !== text

describe('RevenueWonChart', () => {
  beforeEach(() => {
    // jsdom does no layout, so the chart's box is given a size.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(280)
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows the 12-month total at the top right', () => {
    setup()
    const panel = screen.getByRole('region', { name: 'Revenue won' })
    expect(within(panel).getByText('Each month, last 12 months')).toBeInTheDocument()
    expect(within(panel).getByText('$96,500')).toBeInTheDocument()
    expect(within(panel).getByText('in total')).toBeInTheDocument()
  })

  it('labels the months, with the year on the first and "so far" on the current one', () => {
    setup()
    for (const month of ['Jan', 'Jun', 'Dec']) expect(screen.getByText(month)).toBeInTheDocument()
    expect(screen.getByText('2026')).toBeInTheDocument()
    expect(screen.getByText('so far')).toBeInTheDocument()
  })

  it('steps the value axis cleanly in short dollars', () => {
    const chart = setup()
    for (const tick of ['$0', '$25K', '$50K', '$75K', '$100K'])
      expect(within(chart).getByText(tick)).toBeInTheDocument()
  })

  it('gives screen readers each month as a table', () => {
    setup()
    const table = screen.getByRole('table', { name: 'Revenue won each month' })
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Month', 'Revenue won', 'Deals won'])
    expect(within(table).getByRole('row', { name: 'Nov 2026 $84,000 3' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: 'Dec 2026 (so far) $12,500 1' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: 'Jan 2026 $0 0' })).toBeInTheDocument()
  })

  it("shows a month's revenue and deals when the pointer is over it", async () => {
    const chart = setup()
    hover(chart, NOVEMBER)
    expect(await screen.findByText(wholeText('Nov 2026: $84,000 from 3 deals'))).toBeInTheDocument()
  })

  it('marks the current month "so far" in its tooltip', async () => {
    const chart = setup()
    hover(chart, DECEMBER)
    expect(await screen.findByText(wholeText('Dec 2026 (so far): $12,500 from 1 deal'))).toBeInTheDocument()
  })

  it('hides the tooltip when the pointer leaves', async () => {
    const chart = setup()
    hover(chart, NOVEMBER)
    const tip = wholeText('Nov 2026: $84,000 from 3 deals')
    await screen.findByText(tip)
    leave(chart)
    await vi.waitFor(() => expect(screen.queryByText(tip)).toBeNull())
  })
})
