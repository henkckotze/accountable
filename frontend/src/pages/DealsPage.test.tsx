import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { Deal, Role } from '@/lib/types'
import {
  jsonResponse,
  makeContact,
  makeDeal,
  makeOrganization,
  renderWithApp,
  stubApi,
  testClient,
} from '@/test/render'
import { DealsPage } from './DealsPage'

const BRIGHTLINE = { id: 1, name: 'Brightline Logistics' }
const QUILLSOFT = { id: 2, name: 'Quillsoft' }

const RENEWAL = makeDeal(7, 'Brightline renewal', {
  organization_id: 1,
  organization: BRIGHTLINE,
  stage: 'proposal',
  value: 64000,
  probability: 50,
  close_date: '2026-12-01',
})
const SCANNERS = makeDeal(8, 'Depot scanners', {
  main_contact_id: 2,
  main_contact: { id: 2, name: 'Sam Whitaker' },
  stage: 'won',
  value: 12500,
  probability: 100,
  close_date: '2026-11-20',
})
const TABLETS = makeDeal(9, 'Fleet tablets', {
  organization_id: 2,
  organization: QUILLSOFT,
  value: 30000,
  close_date: '2027-02-10',
})
const DEALS = [RENEWAL, SCANNERS, TABLETS]

/** `deals` null: the list hasn't loaded yet, so the page asks the server for it. */
function setup({ deals = DEALS as Deal[] | null, role = 'admin' as Role } = {}) {
  const user = userEvent.setup()
  const client = testClient({
    contacts: [makeContact(1, 'Sarah Chen', BRIGHTLINE), makeContact(2, 'Sam Whitaker', null)],
    organizations: [makeOrganization(1, 'Brightline Logistics'), makeOrganization(2, 'Quillsoft')],
    role,
  })
  if (deals) client.setQueryData(keys.list('deals'), deals)
  renderWithApp(
    <Routes>
      <Route path="/deals" element={<DealsPage />} />
      <Route path="/deals/:id" element={<h1>Deal page</h1>} />
    </Routes>,
    client,
    '/deals',
  )
  return user
}

function names(): string[] {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent ?? '')
}

const row = (name: string) => screen.getByRole('row', { name: new RegExp(name) })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 15, 10, 0))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DealsPage (spec 5.6)', () => {
  it('lists the deals with the latest close date first, and their number in the header', () => {
    setup()
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Deals')
    expect(within(heading).getByText('3')).toBeInTheDocument()
    expect(names()).toEqual(['Fleet tablets', 'Brightline renewal', 'Depot scanners'])
  })

  it('shows each deal with its organization, main contact, stage and figures', () => {
    setup()
    const renewal = row('Brightline renewal')
    expect(within(renewal).getByRole('link', { name: 'Brightline Logistics' })).toHaveAttribute(
      'href',
      '/organizations/1',
    )
    expect(within(renewal).getByRole('link', { name: 'Sarah Chen' })).toHaveAttribute('href', '/contacts/1')
    const cells = within(renewal)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(cells.slice(3, 8)).toEqual(['Proposal', '$64,000', '50%', '$32,000', '1 Dec 2026Late'])
  })

  it('marks a late deal, but not a won one whose close date has passed', () => {
    setup()
    expect(within(row('Brightline renewal')).getByText('Late')).toBeInTheDocument()
    expect(within(row('Depot scanners')).queryByText('Late')).not.toBeInTheDocument()
    expect(within(row('Depot scanners')).getByText('20 Nov 2026')).toBeInTheDocument()
  })

  it('a deal with no organization leaves that cell empty', () => {
    setup()
    expect(within(row('Depot scanners')).getAllByRole('cell')[1]).toBeEmptyDOMElement()
  })

  it('searches by stage, organization and main contact', async () => {
    const user = setup()
    const search = screen.getByRole('searchbox', { name: 'Search deals' })
    await user.type(search, 'won')
    expect(names()).toEqual(['Depot scanners'])
    await user.clear(search)
    await user.type(search, 'quillsoft')
    expect(names()).toEqual(['Fleet tablets'])
    await user.clear(search)
    await user.type(search, 'sam')
    expect(names()).toEqual(['Depot scanners'])
  })

  it('opens a deal when its row is clicked', async () => {
    const user = setup()
    await user.click(within(row('Fleet tablets')).getByText('$30,000'))
    expect(screen.getByRole('heading', { name: 'Deal page' })).toBeInTheDocument()
  })

  it('New deal opens the add form, and Cancel closes it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'New deal' }))
    const dialog = screen.getByRole('dialog', { name: 'New deal' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Edit opens the form with the deal in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit Brightline renewal' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Brightline renewal')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Delete asks first', async () => {
    stubApi(() => jsonResponse({ activities: 0 }))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete Brightline renewal' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Brightline renewal?' })
    expect(await within(dialog).findByText("This can't be undone.")).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('with no deals, says so and offers New deal', async () => {
    const user = setup({ deals: [] })
    expect(screen.getByText('No deals yet.')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'New deal' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1])
    expect(screen.getByRole('dialog', { name: 'New deal' })).toBeInTheDocument()
  })

  it('shows grey placeholders while the deals load', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ deals: null })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the deals couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(() => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return jsonResponse(DEALS)
    })
    const user = setup({ deals: null })
    expect(await screen.findByText("Couldn't load the deals.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Fleet tablets' })).toBeInTheDocument()
  })
})

describe('Deals for each role (RBAC.md, What each role sees)', () => {
  it('Read only sees the deals with no New button and no Edit or Delete icons', () => {
    setup({ role: 'read_only' })
    expect(names()).toEqual(['Fleet tablets', 'Brightline renewal', 'Depot scanners'])
    expect(screen.queryByRole('button', { name: 'New deal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) / })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument()
  })

  it('Read only sees an empty list as its sentence alone', () => {
    setup({ deals: [], role: 'read_only' })
    expect(screen.getByText('No deals yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New/ })).not.toBeInTheDocument()
  })

  it('Read and write sees New, and Edit and Delete on each row', () => {
    setup({ role: 'read_write' })
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Edit / })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Delete / })).toHaveLength(3)
  })
})
