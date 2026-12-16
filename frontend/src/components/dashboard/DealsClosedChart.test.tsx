import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Dashboard } from '@/lib/types'
import { makeDashboard, renderWithApp } from '@/test/render'
import { DealsClosedChart } from './DealsClosedChart'

const closed: Record<string, { won: number; lost: number }> = {
  '2026-06': { won: 2, lost: 6 },
  '2026-11': { won: 3, lost: 1 },
  '2026-12': { won: 1, lost: 0 },
}
const data: Dashboard = makeDashboard({ months: makeDashboard().months.map((m) => ({ ...m, ...closed[m.month] })) })

// The chart is 600px wide: each month's pair of bars is about 46px wide, ending at x=588.
const NOVEMBER = 520
const DECEMBER = 565

function setup() {
  renderWithApp(<DealsClosedChart data={data} />)
  return screen.getByRole('application', { name: 'Deals won and lost each month' })
}

function hover(chart: Element, x: number) {
  fireEvent.mouseMove(chart, { clientX: x, clientY: 120 })
}

/** The element that reads exactly `text`, however many parts it's split into. */
const wholeText = (text: string) => (_: string, element: Element | null) =>
  element?.textContent === text && element.parentElement?.textContent !== text

describe('DealsClosedChart', () => {
  beforeEach(() => {
    // jsdom does no layout, so the chart's box is given a size.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(280)
  })
  afterEach(() => vi.restoreAllMocks())

  it('has a legend for won and lost', () => {
    setup()
    const panel = screen.getByRole('region', { name: 'Deals closed' })
    expect(within(panel).getByText('Won and lost each month, last 12 months')).toBeInTheDocument()
    // Outside the table for screen readers, which has the same headings.
    expect(within(panel).getByText('Won', { ignore: 'table *' })).toBeInTheDocument()
    expect(within(panel).getByText('Lost', { ignore: 'table *' })).toBeInTheDocument()
  })

  it('counts in whole, clean steps up to the busiest month', () => {
    const chart = setup()
    for (const tick of ['0', '2', '4', '6']) expect(within(chart).getByText(tick)).toBeInTheDocument()
    expect(within(chart).queryByText('8')).not.toBeInTheDocument()
  })

  it('labels the months, with the year on the first and "so far" on the current one', () => {
    const chart = setup()
    expect(within(chart).getByText('Jan')).toBeInTheDocument()
    expect(within(chart).getByText('2026')).toBeInTheDocument()
    expect(within(chart).getByText('so far')).toBeInTheDocument()
  })

  it('gives screen readers each month as a table', () => {
    setup()
    const table = screen.getByRole('table', { name: 'Deals won and lost each month' })
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Month', 'Won', 'Lost'])
    expect(within(table).getByRole('row', { name: 'Jun 2026 2 6' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: 'Dec 2026 (so far) 1 0' })).toBeInTheDocument()
  })

  it("shows a month's deals won and lost when the pointer is over it", async () => {
    const chart = setup()
    hover(chart, NOVEMBER)
    expect(await screen.findByText(wholeText('Nov 2026: 3 won, 1 lost'))).toBeInTheDocument()
    hover(chart, DECEMBER)
    expect(await screen.findByText(wholeText('Dec 2026 (so far): 1 won, 0 lost'))).toBeInTheDocument()
  })

  it('hides the tooltip when the pointer leaves', async () => {
    const chart = setup()
    hover(chart, NOVEMBER)
    const tip = wholeText('Nov 2026: 3 won, 1 lost')
    await screen.findByText(tip)
    fireEvent.mouseOut(chart, { relatedTarget: document.body })
    await vi.waitFor(() => expect(screen.queryByText(tip)).toBeNull())
  })
})
