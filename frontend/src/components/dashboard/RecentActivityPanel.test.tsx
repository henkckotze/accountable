import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TimelineEntry } from '@/lib/types'
import { JORDAN, MAYA, renderWithApp } from '@/test/render'
import { RecentActivityPanel } from './RecentActivityPanel'

const BRIGHTLINE = { id: 7, name: 'Brightline renewal' }
const SARAH = { id: 3, name: 'Sarah Chen' }

function entry(over: Partial<TimelineEntry>): TimelineEntry {
  return {
    key: `entry-${over.id ?? 1}`,
    kind: 'activity',
    id: 1,
    occurred_at: '2026-12-14T09:30:00Z', // 11:30 in Johannesburg, where the tests run
    deal: null,
    contact: null,
    activity: null,
    from_stage: null,
    to_stage: null,
    deal_name: null,
    ...over,
  }
}

const call = entry({
  id: 1,
  deal: BRIGHTLINE,
  contact: SARAH,
  activity: {
    id: 1,
    type: 'call',
    contact_id: null,
    deal_id: 7,
    description: 'Talked through the renewal terms',
    occurred_at: '2026-12-14T09:30:00Z',
    follow_up_date: null,
    follow_up_done: false,
    created_by: MAYA,
  },
})
const stageChange = entry({
  id: 2,
  kind: 'stage_changed',
  deal: BRIGHTLINE,
  contact: SARAH,
  from_stage: 'proposal',
  to_stage: 'negotiation',
  occurred_at: '2026-12-13T14:05:00Z',
})
const newCustomer = entry({
  id: 3,
  kind: 'became_customer',
  contact: SARAH,
  deal_name: 'Brightline renewal',
  occurred_at: '2026-12-12T08:00:00Z',
})

const items = () => within(screen.getByRole('list', { name: 'Recent activity entries' })).getAllByRole('listitem')

describe('RecentActivityPanel', () => {
  it('says so when nothing has happened yet', () => {
    renderWithApp(<RecentActivityPanel entries={[]} />)
    expect(screen.getByRole('region', { name: 'Recent activity' })).toHaveTextContent('No activity yet.')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it("shows an activity's type and description, its record as a link, who logged it, and its date and time", () => {
    renderWithApp(<RecentActivityPanel entries={[call]} />)
    const [item] = items()
    expect(item).toHaveTextContent('Call: Talked through the renewal terms')
    expect(item).toHaveTextContent('Brightline renewal·Maya Ortiz·14 Dec 2026, 11:30')
    expect(within(item).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(item).getByText('14 Dec 2026, 11:30')).toHaveAttribute('datetime', '2026-12-14T09:30:00Z')
  })

  it('describes the stage changes and new customers the app recorded, newest first as given', () => {
    renderWithApp(<RecentActivityPanel entries={[call, stageChange, newCustomer]} />)
    const [, moved, customer] = items()
    expect(moved).toHaveTextContent('Moved from Proposal to Negotiation')
    expect(within(moved).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(moved).getByText('13 Dec 2026, 16:05')).toBeInTheDocument()
    expect(customer).toHaveTextContent('Became a customer when Brightline renewal was won')
    expect(within(customer).getByRole('link', { name: 'Sarah Chen' })).toHaveAttribute('href', '/contacts/3')
  })

  it('shows no link for an entry that names no record', () => {
    renderWithApp(<RecentActivityPanel entries={[{ ...newCustomer, contact: null }]} />)
    const [item] = items()
    expect(within(item).queryByRole('link')).not.toBeInTheDocument()
    expect(item).toHaveTextContent('12 Dec 2026, 10:00')
  })

  it('shows a teammate with no name by their email address, and no one on an activity from before sign-in', () => {
    const byJordan = entry({ ...call, id: 4, key: 'entry-4', activity: { ...call.activity!, created_by: JORDAN } })
    const older = entry({ ...call, id: 5, key: 'entry-5', activity: { ...call.activity!, created_by: null } })
    renderWithApp(<RecentActivityPanel entries={[byJordan, older]} />)
    const [jordan, before] = items()
    expect(jordan).toHaveTextContent('Brightline renewal·jordan@accountable.example·14 Dec 2026, 11:30')
    expect(before).toHaveTextContent('Brightline renewal·14 Dec 2026, 11:30')
  })

  it('names no one on the entries the app recorded', () => {
    renderWithApp(<RecentActivityPanel entries={[stageChange, newCustomer]} />)
    for (const item of items()) expect(item).not.toHaveTextContent(/Maya|Logged/)
  })
})
