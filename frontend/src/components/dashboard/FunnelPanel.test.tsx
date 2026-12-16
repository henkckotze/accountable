import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeDashboard, renderWithApp } from '@/test/render'
import { FunnelPanel } from './FunnelPanel'

const funnel = makeDashboard({
  funnel: [
    { stage: 'new', value: 200_000 },
    { stage: 'qualified', value: 150_000 },
    { stage: 'proposal', value: 100_000 },
    { stage: 'negotiation', value: 50_000 },
    { stage: 'won', value: 25_000 },
  ],
})

/** Each stage's name, value and share of New, as a screen reader reads the table. */
const rows = () =>
  within(screen.getByRole('table', { name: /value that reached each stage/ }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => {
      const [, value, share] = within(row).getAllByRole('cell')
      return [within(row).getByRole('rowheader').textContent, value.textContent, share.textContent]
    })

/** A stage's bar: the shape in its row that has a tooltip (Radix marks it with data-state). */
const bar = (stage: string) =>
  within(screen.getByRole('row', { name: new RegExp(`^${stage}`) }))
    .getAllByRole('cell')[0]
    .querySelector('[data-state]')!

describe('FunnelPanel', () => {
  it("shows the value that reached each stage, and its share of New's", () => {
    renderWithApp(<FunnelPanel data={funnel} />)
    expect(screen.getByRole('region', { name: 'Sales funnel' })).toBeInTheDocument()
    expect(rows()).toEqual([
      ['New', '$200,000', '100%'],
      ['Qualified', '$150,000', '75%'],
      ['Proposal', '$100,000', '50%'],
      ['Negotiation', '$50,000', '25%'],
      ['Won', '$25,000', '13%'],
    ])
  })

  it("each stage's bar has a tooltip with its value and share", async () => {
    const user = userEvent.setup()
    renderWithApp(<FunnelPanel data={funnel} />)
    await user.hover(bar('Proposal'))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Proposal: $100,000 (50% of the value at New)')
  })

  it('shows 0% for every stage when nothing reached New', () => {
    renderWithApp(
      <FunnelPanel
        data={makeDashboard({
          funnel: [
            { stage: 'new', value: 0 },
            { stage: 'won', value: 0 },
          ],
        })}
      />,
    )
    expect(rows()).toEqual([
      ['New', '$0', '0%'],
      ['Won', '$0', '0%'],
    ])
  })

  it('shows an empty table when there are no stages to show', () => {
    renderWithApp(<FunnelPanel data={makeDashboard({ funnel: [] })} />)
    expect(rows()).toEqual([])
  })
})
