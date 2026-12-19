import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact, Role } from '@/lib/types'
import { jsonResponse, makeContact, makeOrganization, renderWithApp, stubApi, testClient } from '@/test/render'
import { ContactsPage } from './ContactsPage'

const BRIGHTLINE = { id: 1, name: 'Brightline Logistics' }

const SARAH: Contact = {
  ...makeContact(1, 'Sarah Chen', BRIGHTLINE),
  email: 'sarah@brightline.test',
  phone: '+1 (555) 010-2345',
  job_title: 'Head of Operations',
  status: 'customer',
}
const SAM: Contact = { ...makeContact(2, 'Sam Whitaker', null), phone: 'Ask at reception' }
const PRIYA: Contact = { ...makeContact(3, 'Priya Natarajan', BRIGHTLINE), job_title: 'Buyer' }
const CONTACTS = [SARAH, SAM, PRIYA]

/** `contacts` null: the list hasn't loaded yet, so the page asks the server for it. */
function setup({ contacts = CONTACTS as Contact[] | null, address = '/contacts', role = 'admin' as Role } = {}) {
  const user = userEvent.setup()
  const client = testClient({
    contacts: contacts ?? undefined,
    organizations: [makeOrganization(1, 'Brightline Logistics')],
    role,
  })
  renderWithApp(
    <Routes>
      <Route path="/contacts" element={<ContactsPage />} />
      <Route path="/contacts/:id" element={<h1>Contact page</h1>} />
    </Routes>,
    client,
    address,
  )
  return user
}

function names(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent ?? '')
}

const filter = (label: string) =>
  within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: new RegExp(`^${label}`) })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ContactsPage (spec 5.5)', () => {
  it('lists the contacts by name, with their number in the header', () => {
    setup()
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Contacts')
    expect(within(heading).getByText('3')).toBeInTheDocument()
    expect(names()).toEqual(['Priya Natarajan', 'Sam Whitaker', 'Sarah Chen'])
  })

  it('links the organization, email and phone, and shows a phone with nothing to dial as text', () => {
    setup()
    const sarah = screen.getByRole('row', { name: /Sarah Chen/ })
    expect(within(sarah).getByRole('link', { name: 'Brightline Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    )
    expect(within(sarah).getByRole('link', { name: 'sarah@brightline.test' })).toHaveAttribute(
      'href',
      'mailto:sarah@brightline.test',
    )
    expect(within(sarah).getByRole('link', { name: '+1 (555) 010-2345' })).toHaveAttribute('href', 'tel:+15550102345')
    expect(within(sarah).getByText('Customer')).toBeInTheDocument()

    const sam = screen.getByRole('row', { name: /Sam Whitaker/ })
    expect(within(sam).getByText('Ask at reception')).toBeInTheDocument()
    expect(within(sam).queryByRole('link', { name: 'Ask at reception' })).not.toBeInTheDocument()
    expect(within(sam).getByText('Lead')).toBeInTheDocument()
  })

  it('filters by status, with each option counting its contacts', async () => {
    const user = setup()
    expect(filter('All')).toHaveTextContent('3')
    expect(filter('All')).toHaveAttribute('aria-pressed', 'true')
    expect(filter('Leads')).toHaveTextContent('2')
    expect(filter('Qualified')).toHaveTextContent('0')
    expect(filter('Customers')).toHaveTextContent('1')

    await user.click(filter('Leads'))
    expect(filter('Leads')).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['Priya Natarajan', 'Sam Whitaker'])

    await user.click(filter('Qualified'))
    expect(screen.getByText('No contacts with this status yet.')).toBeInTheDocument()

    await user.click(filter('All'))
    expect(names()).toHaveLength(3)
  })

  it('opens on the status the address names', () => {
    setup({ address: '/contacts?status=customer' })
    expect(filter('Customers')).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['Sarah Chen'])
  })

  it('shows every contact when the address names a status that does not exist', () => {
    setup({ address: '/contacts?status=archived' })
    expect(filter('All')).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toHaveLength(3)
  })

  it('searches the job title and organization too', async () => {
    const user = setup()
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'buyer')
    expect(names()).toEqual(['Priya Natarajan'])
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'brightline')
    expect(names()).toEqual(['Priya Natarajan', 'Sarah Chen'])
  })

  it('New contact starts with the filtered status, and Cancel closes it', async () => {
    const user = setup({ address: '/contacts?status=customer' })
    await user.click(screen.getByRole('button', { name: 'New contact' }))
    const dialog = screen.getByRole('dialog', { name: 'New contact' })
    expect(within(dialog).getByRole('radio', { name: 'Customer' })).toHaveAttribute('aria-checked', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('New contact starts as a lead when no status is filtered', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'New contact' }))
    expect(screen.getByRole('radio', { name: 'Lead' })).toHaveAttribute('aria-checked', 'true')
  })

  it('opens a contact when its row is clicked', async () => {
    const user = setup()
    await user.click(screen.getByRole('cell', { name: 'Head of Operations' }))
    expect(screen.getByRole('heading', { name: 'Contact page' })).toBeInTheDocument()
  })

  it('Edit opens the form with the contact in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit Sarah Chen' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Sarah Chen')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Delete asks first and says what else goes', async () => {
    stubApi(() => jsonResponse({ activities: 2, blocking_deals: [] }))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete Sarah Chen' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Sarah Chen?' })
    expect(
      await within(dialog).findByText(
        "The 2 activities logged on this contact will be deleted too. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('with no contacts, says so and offers New contact', async () => {
    const user = setup({ contacts: [] })
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'New contact' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1])
    expect(screen.getByRole('dialog', { name: 'New contact' })).toBeInTheDocument()
  })

  it('shows grey placeholders while the contacts load, on a filtered view too', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ contacts: null, address: '/contacts?status=lead' })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the contacts couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(() => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return jsonResponse(CONTACTS)
    })
    const user = setup({ contacts: null })
    expect(await screen.findByText("Couldn't load the contacts.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Sarah Chen' })).toBeInTheDocument()
  })
})

describe('Contacts for each role (RBAC.md, What each role sees)', () => {
  it('Read only sees the contacts with no New button and no Edit or Delete icons', () => {
    setup({ role: 'read_only' })
    expect(names()).toEqual(['Priya Natarajan', 'Sam Whitaker', 'Sarah Chen'])
    expect(screen.queryByRole('button', { name: 'New contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) / })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument()
  })

  it('Read only sees an empty list as its sentence alone', () => {
    setup({ contacts: [], role: 'read_only' })
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New/ })).not.toBeInTheDocument()
  })

  it('Read and write sees New, and Edit and Delete on each row', () => {
    setup({ role: 'read_write' })
    expect(screen.getByRole('button', { name: 'New contact' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Edit / })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Delete / })).toHaveLength(3)
  })
})
