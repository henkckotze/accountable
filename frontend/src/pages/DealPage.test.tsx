import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { DealDetail, Role } from '@/lib/types'
import {
  addedBy,
  jsonResponse,
  makeContact,
  makeDeal,
  makeOrganization,
  renderWithApp,
  SAM,
  seedTimeline,
  stubApi,
  testClient,
} from '@/test/render'
import { DealPage } from './DealPage'

const BRIGHTLINE = { id: 1, name: 'Brightline Logistics' }

const RENEWAL: DealDetail = {
  ...makeDeal(7, 'Brightline renewal', {
    organization_id: 1,
    organization: BRIGHTLINE,
    stage: 'proposal',
    value: 64000,
    probability: 50,
    close_date: '2026-12-01',
  }),
  ...addedBy(),
}

/** `deal` null: it hasn't loaded yet, so the page asks the server for it. */
function setup({ deal = RENEWAL as DealDetail | null, address = '/deals/7', role = 'admin' as Role } = {}) {
  const user = userEvent.setup()
  const client = testClient({
    contacts: [makeContact(1, 'Sarah Chen', BRIGHTLINE)],
    organizations: [makeOrganization(1, 'Brightline Logistics')],
    role,
  })
  if (deal) {
    client.setQueryData(keys.record('deals', deal.id), deal)
    seedTimeline(client, 'deals', deal.id)
  }
  renderWithApp(
    <Routes>
      <Route path="/deals/:id" element={<DealPage />} />
      <Route path="/deals" element={<h1>Deals list</h1>} />
    </Routes>,
    client,
    address,
  )
  return user
}

const header = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement
const figure = (label: string) => within(header()).getByText(label).closest('div')
const currentStep = () =>
  within(screen.getByRole('list', { name: 'Stage' }))
    .getAllByRole('listitem')
    .find((step) => step.getAttribute('aria-current') === 'step')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 15, 10, 0))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DealPage (spec 5.6)', () => {
  it('shows the name, the stage, and Late when the close date has passed', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Brightline renewal' })).toBeInTheDocument()
    const title = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement
    expect(within(title).getByText('Proposal')).toBeInTheDocument()
    expect(within(title).getByText('Late')).toBeInTheDocument()
  })

  it('says who added the deal and who last changed it, under the header', () => {
    setup({ deal: { ...RENEWAL, updated_by: SAM, updated_at: '2026-12-15T09:00:00Z' } })
    expect(screen.getByText(/^Added by/)).toHaveTextContent(
      'Added by Maya Ortiz on 1 Jan 2026. Last changed by Sam Patel on 15 Dec 2026.',
    )
  })

  it('has no "Added by" line for a deal from before sign-in', () => {
    setup({ deal: { ...RENEWAL, created_by: null, updated_by: null } })
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument()
  })

  it('marks the current stage on the stage track', () => {
    setup()
    expect(currentStep()).toHaveTextContent('Proposal')
  })

  it('shows the value, probability, expected revenue and close date', () => {
    setup()
    expect(figure('Value')).toHaveTextContent('$64,000')
    expect(figure('Probability')).toHaveTextContent('50%')
    expect(figure('Expected revenue')).toHaveTextContent('$32,000')
    expect(figure('Close date')).toHaveTextContent('1 Dec 2026Late')
  })

  it('links the organization and main contact', () => {
    setup()
    expect(within(header()).getByRole('link', { name: 'Brightline Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    )
    expect(within(header()).getByRole('link', { name: 'Sarah Chen' })).toHaveAttribute('href', '/contacts/1')
  })

  it('says None when the deal has no organization', () => {
    setup({ deal: { ...RENEWAL, organization: null, organization_id: null } })
    expect(within(header()).getByText('Organization: None')).toBeInTheDocument()
  })

  it("a won deal isn't late, and the track ends at Won", () => {
    setup({ deal: { ...RENEWAL, stage: 'won', probability: 100 } })
    expect(within(header()).queryByText('Late')).not.toBeInTheDocument()
    expect(currentStep()).toHaveTextContent('Won')
  })

  it('shows the timeline with Log activity', () => {
    setup()
    const timeline = screen.getByRole('region', { name: 'Timeline' })
    expect(within(timeline).getByRole('form', { name: 'Log activity' })).toBeInTheDocument()
  })

  it('Edit opens the form with the deal in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Brightline renewal')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Delete asks first, then goes back to the deals', async () => {
    stubApi(({ method, path }) => {
      if (path === '/deals/7/delete-impact') return jsonResponse({ activities: 3 })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      return jsonResponse([])
    })
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Brightline renewal?' })
    await within(dialog).findByText(/The 3 activities logged on this deal will be deleted too/)
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('heading', { name: 'Deals list' })).toBeInTheDocument()
  })

  it("an address that isn't a deal's says the deal doesn't exist", () => {
    setup({ deal: null, address: '/deals/7a' })
    expect(screen.getByRole('heading', { name: "This deal doesn't exist. It may have been deleted." })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to deals' })).toHaveAttribute('href', '/deals')
  })

  it("a deal the server doesn't have says it doesn't exist", async () => {
    stubApi(() => jsonResponse({ detail: 'Deal not found' }, 404))
    setup({ deal: null, address: '/deals/99' })
    expect(
      await screen.findByRole('heading', { name: "This deal doesn't exist. It may have been deleted." }),
    ).toBeInTheDocument()
  })

  it('shows grey placeholders while the deal loads', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ deal: null })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the deal couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(({ path }) => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return path.includes('timeline') ? jsonResponse({ entries: [], has_more: false }) : jsonResponse(RENEWAL)
    })
    const user = setup({ deal: null })
    expect(await screen.findByText("Couldn't load this deal.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Brightline renewal' })).toBeInTheDocument()
  })
})

describe('The deal page for each role (RBAC.md, What each role sees)', () => {
  const controls = ['Edit', 'Delete', 'Log activity']

  it('Read only sees the record with none of Edit, Delete, Log activity', () => {
    setup({ role: 'read_only' })
    expect(screen.getByRole('heading', { level: 1, name: 'Brightline renewal' })).toBeInTheDocument()
    for (const name of controls) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('Read and write sees every one of them', () => {
    setup({ role: 'read_write' })
    for (const name of controls) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })
})
