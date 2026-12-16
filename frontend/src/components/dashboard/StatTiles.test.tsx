import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Dashboard } from '@/lib/types'
import { makeDashboard, renderWithApp } from '@/test/render'
import { StatTiles } from './StatTiles'

const data: Dashboard = makeDashboard({
  revenue_won: 96_500,
  won_count: 4,
  lost_count: 2,
  months: makeDashboard().months.map((m, i) => ({ ...m, revenue_won: i * 1000 })),
  // Nothing open at Qualified.
  open_by_stage: [
    { stage: 'new', count: 2, value: 10_000, expected: 1_000 },
    { stage: 'proposal', count: 1, value: 20_000, expected: 10_000 },
    { stage: 'negotiation', count: 1, value: 30_000, expected: 22_500 },
  ],
  open_totals: { count: 4, value: 60_000, expected: 33_500 },
})

const tile = (label: string) => screen.getByRole('group', { name: label })

describe('StatTiles', () => {
  it('Revenue won: the last 12 months, and how many deals it came from', () => {
    renderWithApp(<StatTiles data={data} />)
    const revenue = tile('Revenue won')
    expect(within(revenue).getByText('Last 12 months')).toBeInTheDocument()
    expect(within(revenue).getByText('$96,500')).toBeInTheDocument()
    expect(within(revenue).getByText('From 4 deals won')).toBeInTheDocument()
  })

  it('Open pipeline: the open value and deals, with a bar split by stage', () => {
    renderWithApp(<StatTiles data={data} />)
    const open = tile('Open pipeline')
    expect(within(open).getByText('$60,000')).toBeInTheDocument()
    expect(within(open).getByText('4 open deals')).toBeInTheDocument()
    expect(
      within(open).getByRole('img', {
        name: 'New: $10,000, Qualified: $0, Proposal: $20,000, Negotiation: $30,000',
      }),
    ).toBeInTheDocument()
  })

  it("each part of the Open pipeline bar names its stage's value; a stage with nothing open has no part", async () => {
    const user = userEvent.setup()
    renderWithApp(<StatTiles data={data} />)
    const bar = within(tile('Open pipeline')).getByRole('img')
    const tips: string[] = []
    for (const part of Array.from(bar.children)) {
      await user.hover(part)
      tips.push((await screen.findByRole('tooltip')).textContent ?? '')
      await user.unhover(part)
    }
    expect(tips).toEqual(['New: $10,000', 'Proposal: $20,000', 'Negotiation: $30,000'])
  })

  it("Expected revenue: the open deals' expected revenue, and its share of the open value", () => {
    renderWithApp(<StatTiles data={data} />)
    const expected = tile('Expected revenue')
    expect(within(expected).getByText('$33,500')).toBeInTheDocument()
    expect(within(expected).getByText('56% of open value')).toBeInTheDocument()
    expect(within(expected).getByRole('img', { name: '56% of open value' })).toBeInTheDocument()
    expect(within(expected).getByText('Weighted by probability of close')).toBeInTheDocument()
  })

  it('Win rate: won as a share of closed deals in the last 12 months', async () => {
    const user = userEvent.setup()
    renderWithApp(<StatTiles data={data} />)
    const winRate = tile('Win rate')
    expect(within(winRate).getByText('Last 12 months')).toBeInTheDocument()
    expect(within(winRate).getByText('67%')).toBeInTheDocument()
    expect(within(winRate).getByText('4 won, 2 lost', { selector: 'p' })).toBeInTheDocument()
    await user.hover(within(winRate).getByRole('img', { name: '4 won, 2 lost' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('4 won, 2 lost')
  })

  it('counts a single deal as one deal', () => {
    renderWithApp(
      <StatTiles
        data={{
          ...data,
          won_count: 1,
          lost_count: 0,
          open_by_stage: [{ stage: 'proposal', count: 1, value: 20_000, expected: 10_000 }],
          open_totals: { count: 1, value: 20_000, expected: 10_000 },
        }}
      />,
    )
    expect(within(tile('Revenue won')).getByText('From 1 deal won')).toBeInTheDocument()
    expect(within(tile('Open pipeline')).getByText('1 open deal')).toBeInTheDocument()
    expect(within(tile('Win rate')).getByText('100%')).toBeInTheDocument()
  })

  it('with nothing open and nothing closed, the figures are zero and the win rate says so', () => {
    renderWithApp(<StatTiles data={makeDashboard()} />)
    expect(within(tile('Revenue won')).getByText('$0')).toBeInTheDocument()
    expect(within(tile('Open pipeline')).getByText('0 open deals')).toBeInTheDocument()
    expect(within(tile('Expected revenue')).getByRole('img', { name: '0% of open value' })).toBeInTheDocument()
    expect(within(tile('Win rate')).getByText('None closed')).toBeInTheDocument()
    expect(within(tile('Win rate')).getByText('0 won, 0 lost', { selector: 'p' })).toBeInTheDocument()
  })
})
