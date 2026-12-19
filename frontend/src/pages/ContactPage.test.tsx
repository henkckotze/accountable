import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { ContactDetail, Role } from '@/lib/types'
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
  JORDAN,
} from '@/test/render'
import { ContactPage } from './ContactPage'

const BRIGHTLINE = { id: 1, name: 'Brightline Logistics' }

const SARAH: ContactDetail = {
  ...makeContact(1, 'Sarah Chen', BRIGHTLINE),
  email: 'sarah@brightline.test',
  phone: '+1 (555) 010-2345',
  job_title: 'Head of Operations',
  status: 'customer',
  deals: [
    makeDeal(7, 'Brightline renewal', {
      organization_id: 1,
      organization: BRIGHTLINE,
      stage: 'proposal',
      value: 64000,
    }),
  ],
  ...addedBy(),
}

/** `contact` null: it hasn't loaded yet, so the page asks the server for it. */
function setup({ contact = SARAH as ContactDetail | null, address = '/contacts/1', role = 'admin' as Role } = {}) {
  const user = userEvent.setup()
  const client = testClient({
    contacts: [makeContact(1, 'Sarah Chen', BRIGHTLINE)],
    organizations: [makeOrganization(1, 'Brightline Logistics')],
    role,
  })
  if (contact) {
    client.setQueryData(keys.record('contacts', contact.id), contact)
    seedTimeline(client, 'contacts', contact.id)
  }
  renderWithApp(
    <Routes>
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="/contacts" element={<h1>Contacts list</h1>} />
    </Routes>,
    client,
    address,
  )
  return user
}

const header = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ContactPage (spec 5.5)', () => {
  it('shows the name, status, job title, organization, email and phone', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeInTheDocument()
    expect(within(header()).getByText('Customer')).toBeInTheDocument()
    expect(within(header()).getByText(/Head of Operations at/)).toBeInTheDocument()
    expect(within(header()).getByRole('link', { name: 'Brightline Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    )
    expect(within(header()).getByRole('link', { name: 'sarah@brightline.test' })).toHaveAttribute(
      'href',
      'mailto:sarah@brightline.test',
    )
    expect(within(header()).getByRole('link', { name: '+1 (555) 010-2345' })).toHaveAttribute(
      'href',
      'tel:+15550102345',
    )
  })

  it('says who added the contact, by email address when they have no name', () => {
    setup({ contact: { ...SARAH, ...addedBy({ created_by: JORDAN, updated_by: JORDAN }) } })
    expect(screen.getByText(/^Added by/)).toHaveTextContent(/^Added by jordan@accountable\.example on 1 Jan 2026\.$/)
  })

  it('has no "Added by" line for a contact from before sign-in', () => {
    setup({ contact: { ...SARAH, created_by: null, updated_by: null } })
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument()
  })

  it('leaves out what the contact does not have, and shows a phone with nothing to dial as text', () => {
    setup({
      contact: { ...SARAH, organization: null, organization_id: null, email: null, phone: 'Ask at reception' },
    })
    expect(within(header()).getByText('Head of Operations')).toBeInTheDocument() // with no " at "
    expect(within(header()).getByText('Ask at reception')).toBeInTheDocument()
    expect(within(header()).queryAllByRole('link')).toHaveLength(0)
  })

  it('shows the organization alone when there is no job title', () => {
    setup({ contact: { ...SARAH, job_title: null, phone: null } })
    expect(within(header()).getByRole('link', { name: 'Brightline Logistics' })).toBeInTheDocument()
    expect(within(header()).queryByText(/ at /)).not.toBeInTheDocument()
    expect(within(header()).queryByRole('link', { name: /555/ })).not.toBeInTheDocument()
  })

  it('lists the deals where the contact is the main contact', () => {
    setup()
    const deals = screen.getByRole('region', { name: /Deals/ })
    expect(within(deals).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(deals).getByText('Proposal')).toBeInTheDocument()
    expect(within(deals).getByText('$64,000')).toBeInTheDocument()
  })

  it('says when the contact is the main contact on no deals', () => {
    setup({ contact: { ...SARAH, deals: [] } })
    expect(screen.getByText('No deals where Sarah Chen is the main contact.')).toBeInTheDocument()
  })

  it('shows the timeline with Log activity', () => {
    setup()
    const timeline = screen.getByRole('region', { name: 'Timeline' })
    expect(within(timeline).getByRole('form', { name: 'Log activity' })).toBeInTheDocument()
    expect(within(timeline).getByText('No activity yet.')).toBeInTheDocument()
  })

  it('Add deal fills in the contact and their organization', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    const dialog = screen.getByRole('dialog', { name: 'New deal' })
    expect(within(dialog).getByRole('combobox', { name: 'Main contact' })).toHaveTextContent('Sarah Chen')
    expect(within(dialog).getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Brightline Logistics')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Edit opens the form with the contact in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Sarah Chen')
  })

  it('Delete asks first, then goes back to the contacts', async () => {
    stubApi(({ method, path }) => {
      if (path === '/contacts/1/delete-impact') return jsonResponse({ activities: 0, blocking_deals: [] })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      return jsonResponse([])
    })
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Sarah Chen?' })
    await within(dialog).findByText("This can't be undone.")
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByRole('heading', { name: 'Contacts list' })).toBeInTheDocument()
  })

  it("an address that isn't a contact's says the contact doesn't exist", () => {
    setup({ contact: null, address: '/contacts/sarah' })
    expect(
      screen.getByRole('heading', { name: "This contact doesn't exist. It may have been deleted." }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to contacts' })).toHaveAttribute('href', '/contacts')
  })

  it("a contact the server doesn't have says it doesn't exist", async () => {
    stubApi(() => jsonResponse({ detail: 'Contact not found' }, 404))
    setup({ contact: null, address: '/contacts/99' })
    expect(
      await screen.findByRole('heading', { name: "This contact doesn't exist. It may have been deleted." }),
    ).toBeInTheDocument()
  })

  it('shows grey placeholders while the contact loads', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ contact: null })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the contact couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(({ path }) => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return path.includes('timeline') ? jsonResponse({ entries: [], has_more: false }) : jsonResponse(SARAH)
    })
    const user = setup({ contact: null })
    expect(await screen.findByText("Couldn't load this contact.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeInTheDocument()
  })
})

describe('The contact page for each role (RBAC.md, What each role sees)', () => {
  const controls = ['Edit', 'Delete', 'Add deal', 'Log activity']

  it('Read only sees the record with none of Edit, Delete, Add deal, Log activity', () => {
    setup({ role: 'read_only' })
    expect(screen.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeInTheDocument()
    for (const name of controls) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
  })

  it('Read and write sees every one of them', () => {
    setup({ role: 'read_write' })
    for (const name of controls) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })
})
