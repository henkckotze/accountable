import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { OrganizationDetail, Role } from '@/lib/types'
import {
  jsonResponse,
  makeContact,
  makeDeal,
  makeOrganization,
  renderWithApp,
  seedTimeline,
  stubApi,
  testClient,
  addedBy,
  SAM,
} from '@/test/render'
import { OrganizationPage } from './OrganizationPage'

const REF = { id: 1, name: 'Brightline Logistics' }

const BRIGHTLINE: OrganizationDetail = {
  ...makeOrganization(1, 'Brightline Logistics'),
  website: 'https://brightline.test/',
  notes: 'Renewal due in January.',
  contacts: [
    { ...makeContact(1, 'Sarah Chen', REF), job_title: 'Head of Operations', email: 'sarah@brightline.test' },
    { ...makeContact(3, 'Priya Natarajan', REF), status: 'qualified' },
  ],
  deals: [makeDeal(7, 'Brightline renewal', { organization_id: 1, organization: REF, value: 64000 })],
  open_value: 94000,
  expected_revenue: 47000,
  revenue_won: 120500,
  ...addedBy(),
}

/** `organization` null: it hasn't loaded yet, so the page asks the server for it. */
function setup({
  organization = BRIGHTLINE as OrganizationDetail | null,
  address = '/organizations/1',
  role = 'admin' as Role,
} = {}) {
  const user = userEvent.setup()
  const client = testClient({
    contacts: [makeContact(1, 'Sarah Chen', REF)],
    organizations: [makeOrganization(1, 'Brightline Logistics')],
    role,
  })
  if (organization) {
    client.setQueryData(keys.record('organizations', organization.id), organization)
    seedTimeline(client, 'organizations', organization.id)
  }
  renderWithApp(
    <Routes>
      <Route path="/organizations/:id" element={<OrganizationPage />} />
      <Route path="/organizations" element={<h1>Organizations list</h1>} />
    </Routes>,
    client,
    address,
  )
  return user
}

const header = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement
const figure = (label: string) => screen.getByText(label).closest('div')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OrganizationPage (spec 5.4)', () => {
  it('shows the name, industry and website, and the three figures', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeInTheDocument()
    expect(within(header()).getByText('Logistics')).toBeInTheDocument()
    const website = within(header()).getByRole('link', { name: 'brightline.test' })
    expect(website).toHaveAttribute('href', 'https://brightline.test/')
    expect(website).toHaveAttribute('target', '_blank')
    expect(figure('Open value')).toHaveTextContent('$94,000')
    expect(figure('Expected revenue')).toHaveTextContent('$47,000')
    expect(figure('Revenue won (all time)')).toHaveTextContent('$120,500')
  })

  it('says who added the organization and who last changed it, under the header', () => {
    setup({ organization: { ...BRIGHTLINE, ...addedBy({ updated_by: SAM }), updated_at: '2026-12-15T09:00:00Z' } })
    expect(screen.getByText(/^Added by/)).toHaveTextContent(
      'Added by Maya Ortiz on 1 Jan 2026. Last changed by Sam Patel on 15 Dec 2026.',
    )
  })

  it('has no "Added by" line for an organization from before sign-in', () => {
    setup({ organization: { ...BRIGHTLINE, created_by: null, updated_by: null } })
    expect(screen.getByRole('heading', { name: 'Brightline Logistics' })).toBeInTheDocument()
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument()
  })

  it('shows the notes', () => {
    setup()
    expect(within(screen.getByRole('region', { name: 'Notes' })).getByText('Renewal due in January.')).toBeVisible()
  })

  it('leaves out the notes, industry and website when there are none', () => {
    setup({ organization: { ...BRIGHTLINE, notes: null, industry: null, website: null } })
    expect(screen.queryByRole('region', { name: 'Notes' })).not.toBeInTheDocument()
    expect(within(header()).queryByText('Logistics')).not.toBeInTheDocument()
    expect(within(header()).queryByRole('link')).not.toBeInTheDocument()
  })

  it("lists the organization's contacts with their job title, status and email", () => {
    setup()
    const contacts = screen.getByRole('region', { name: /Contacts/ })
    const sarah = within(contacts).getByRole('row', { name: /Sarah Chen/ })
    expect(within(sarah).getByRole('link', { name: 'Sarah Chen' })).toHaveAttribute('href', '/contacts/1')
    expect(within(sarah).getByText('Head of Operations')).toBeInTheDocument()
    expect(within(sarah).getByText('Lead')).toBeInTheDocument()
    expect(within(sarah).getByRole('link', { name: 'sarah@brightline.test' })).toHaveAttribute(
      'href',
      'mailto:sarah@brightline.test',
    )
    const priya = within(contacts).getByRole('row', { name: /Priya Natarajan/ })
    expect(within(priya).getByText('Qualified')).toBeInTheDocument()
    expect(within(priya).getAllByRole('link')).toHaveLength(1)
  })

  it("lists the organization's deals", () => {
    setup()
    const deals = screen.getByRole('region', { name: /Deals/ })
    expect(within(deals).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(deals).getByText('$64,000')).toBeInTheDocument()
  })

  it('says when there are no contacts or deals yet', () => {
    setup({ organization: { ...BRIGHTLINE, contacts: [], deals: [] } })
    expect(within(screen.getByRole('region', { name: /Contacts/ })).getByText('No contacts yet.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: /Deals/ })).getByText('No deals yet.')).toBeInTheDocument()
  })

  it('shows the timeline without Log activity', () => {
    setup()
    const timeline = screen.getByRole('region', { name: 'Timeline' })
    expect(within(timeline).getByText('No activity yet.')).toBeInTheDocument()
    expect(within(timeline).queryByRole('form', { name: 'Log activity' })).not.toBeInTheDocument()
  })

  it('Add contact fills in this organization', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    const dialog = screen.getByRole('dialog', { name: 'New contact' })
    expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Brightline Logistics')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Add deal fills in this organization', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'New deal' })
    expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Brightline Logistics')
    expect(within(dialog).getByRole('combobox', { name: 'Main contact' })).not.toHaveTextContent('Sarah Chen')
  })

  it('Edit opens the form with the organization in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Brightline Logistics')
  })

  it('Delete asks first, then goes back to the organizations', async () => {
    stubApi(({ method, path }) => {
      if (path === '/organizations/1/delete-impact') return jsonResponse({ contacts: 2, deals: 1 })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      return jsonResponse([])
    })
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Brightline Logistics?' })
    await within(dialog).findByText(/Its 2 contacts and 1 deal will be kept/)
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('heading', { name: 'Organizations list' })).toBeInTheDocument()
  })

  it("an address that isn't an organization's says it doesn't exist", () => {
    setup({ organization: null, address: '/organizations/new' })
    expect(
      screen.getByRole('heading', { name: "This organization doesn't exist. It may have been deleted." }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to organizations' })).toHaveAttribute('href', '/organizations')
  })

  it("an organization the server doesn't have says it doesn't exist", async () => {
    stubApi(() => jsonResponse({ detail: 'Organization not found' }, 404))
    setup({ organization: null, address: '/organizations/99' })
    expect(
      await screen.findByRole('heading', { name: "This organization doesn't exist. It may have been deleted." }),
    ).toBeInTheDocument()
  })

  it('shows grey placeholders while the organization loads', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ organization: null })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the organization couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(({ path }) => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return path.includes('timeline') ? jsonResponse({ entries: [], has_more: false }) : jsonResponse(BRIGHTLINE)
    })
    const user = setup({ organization: null })
    expect(await screen.findByText("Couldn't load this organization.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeInTheDocument()
  })
})

describe('The organization page for each role (RBAC.md, What each role sees)', () => {
  const controls = ['Edit', 'Delete', 'Add contact', 'Add deal']

  it('Read only sees the record with none of Edit, Delete, Add contact, Add deal', () => {
    setup({ role: 'read_only' })
    expect(screen.getByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeInTheDocument()
    for (const name of controls) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('Read and write sees every one of them', () => {
    setup({ role: 'read_write' })
    for (const name of controls) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })
})
