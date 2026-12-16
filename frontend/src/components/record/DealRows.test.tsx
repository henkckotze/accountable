import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeDeal, renderWithApp } from '@/test/render'
import { DealRows } from './DealRows'

describe('DealRows (spec 5.4 and 5.5)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0))
  })
  afterEach(() => vi.useRealTimers())

  it("shows each deal's name as a link, its stage, value and close date", () => {
    renderWithApp(
      <DealRows
        deals={[
          makeDeal(7, 'Brightline renewal', { stage: 'negotiation', value: 64000, close_date: '2027-01-29' }),
          makeDeal(8, 'Depot scanners', { stage: 'won', value: 12500.5, close_date: '2026-11-02' }),
        ]}
      />,
    )
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Name',
      'Stage',
      'Value',
      'Close date',
    ])
    const [, renewal, scanners] = screen.getAllByRole('row')
    expect(within(renewal).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(renewal).toHaveTextContent('Negotiation')
    expect(renewal).toHaveTextContent('$64,000')
    expect(renewal).toHaveTextContent('29 Jan 2027')
    expect(within(scanners).getByRole('link', { name: 'Depot scanners' })).toHaveAttribute('href', '/deals/8')
    expect(scanners).toHaveTextContent('Won')
    expect(scanners).toHaveTextContent('$12,501')
    expect(screen.queryByText('Late')).not.toBeInTheDocument()
  })

  it('a late deal shows Late beside its close date', () => {
    renderWithApp(
      <DealRows deals={[makeDeal(7, 'Brightline renewal', { stage: 'proposal', close_date: '2026-12-14' })]} />,
    )
    const [, row] = screen.getAllByRole('row')
    expect(row).toHaveTextContent('14 Dec 2026')
    expect(within(row).getByText('Late')).toBeInTheDocument()
  })

  it('with no deals, only the headings show', () => {
    renderWithApp(<DealRows deals={[]} />)
    expect(screen.getAllByRole('row')).toHaveLength(1)
  })
})
