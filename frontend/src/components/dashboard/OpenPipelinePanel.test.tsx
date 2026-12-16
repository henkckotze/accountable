import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeDashboard, renderWithApp } from '@/test/render'
import { OpenPipelinePanel } from './OpenPipelinePanel'

// Nothing open at Qualified.
const data = makeDashboard({
  open_by_stage: [
    { stage: 'new', count: 2, value: 10_000, expected: 1_000 },
    { stage: 'proposal', count: 1, value: 20_000, expected: 10_000 },
    { stage: 'negotiation', count: 3, value: 30_000, expected: 22_500 },
  ],
  open_totals: { count: 6, value: 60_000, expected: 33_500 },
})

/** Each row's cells as text, the bar's cell left empty. */
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')].map((cell) => cell.textContent),
    )

/** A stage's bar: the shape in its row that has a tooltip (Radix marks it with data-state). */
const bar = (stage: string) =>
  within(screen.getByRole('row', { name: new RegExp(`^${stage}`) }))
    .getAllByRole('cell')[1]
    .querySelector('[data-state]')!

describe('OpenPipelinePanel', () => {
  it('has a row for each open stage, in order, and the totals at the bottom', () => {
    renderWithApp(<OpenPipelinePanel data={data} />)
    expect(screen.getByRole('region', { name: 'Open pipeline' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('table'))
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Stage', 'Deals', 'Bar', 'Value', 'Expected'])
    expect(rows()).toEqual([
      ['New', '2', '', '$10,000', '$1,000'],
      ['Qualified', '0', '', '$0', '$0'],
      ['Proposal', '1', '', '$20,000', '$10,000'],
      ['Negotiation', '3', '', '$30,000', '$22,500'],
      ['All open stages', '6', '', '$60,000', '$33,500'],
    ])
  })

  it('has a legend for the value and the expected revenue', () => {
    renderWithApp(<OpenPipelinePanel data={data} />)
    const panel = screen.getByRole('region', { name: 'Open pipeline' })
    expect(within(panel).getByText('Value', { ignore: 'th' })).toBeInTheDocument()
    expect(within(panel).getByText('Expected revenue')).toBeInTheDocument()
  })

  it("each stage's bar has a tooltip with its deals, value and expected revenue", async () => {
    const user = userEvent.setup()
    renderWithApp(<OpenPipelinePanel data={data} />)
    await user.hover(bar('Proposal'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Proposal: 1 deal$20,000 value$10,000 expected revenue',
    )
    await user.unhover(bar('Proposal'))
    await user.hover(bar('Negotiation'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Negotiation: 3 deals')
  })
})
