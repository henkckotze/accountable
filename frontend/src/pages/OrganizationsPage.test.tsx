import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OrganizationListItem, Role } from '@/lib/types'
import { jsonResponse, makeOrganization, renderWithApp, stubApi, testClient } from '@/test/render'
import { OrganizationsPage } from './OrganizationsPage'

const BRIGHTLINE: OrganizationListItem = {
  ...makeOrganization(1, 'Brightline Logistics'),
  website: 'https://www.brightline.test/',
  contact_count: 4,
  open_deal_count: 2,
  open_value: 94000,
}
const QUILLSOFT: OrganizationListItem = { ...makeOrganization(2, 'Quillsoft'), industry: 'Software', contact_count: 1 }
const JUNIPER: OrganizationListItem = { ...makeOrganization(3, 'Juniper & Co'), industry: null }
const ORGANIZATIONS = [BRIGHTLINE, QUILLSOFT, JUNIPER]

/** `organizations` null: the list hasn't loaded yet, so the page asks the server for it. */
function setup({ organizations = ORGANIZATIONS as OrganizationListItem[] | null, role = 'admin' as Role } = {}) {
  const user = userEvent.setup()
  renderWithApp(
    <Routes>
      <Route path="/organizations" element={<OrganizationsPage />} />
      <Route path="/organizations/:id" element={<h1>Organization page</h1>} />
    </Routes>,
    testClient({ organizations: organizations ?? undefined, role }),
    '/organizations',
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

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OrganizationsPage (spec 5.4)', () => {
  it('lists the organizations by name, with their number in the header', () => {
    setup()
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading).toHaveTextContent('Organizations')
    expect(within(heading).getByText('3')).toBeInTheDocument()
    expect(names()).toEqual(['Brightline Logistics', 'Juniper & Co', 'Quillsoft'])
  })

  it('shows the website without https:// as a link that opens in a new tab, and the figures', () => {
    setup()
    const brightline = row('Brightline Logistics')
    const website = within(brightline).getByRole('link', { name: 'www.brightline.test' })
    expect(website).toHaveAttribute('href', 'https://www.brightline.test/')
    expect(website).toHaveAttribute('target', '_blank')
    const cells = within(brightline)
      .getAllByRole('cell')
      .map((cell) => cell.textContent)
    expect(cells.slice(1, 6)).toEqual(['Logistics', 'www.brightline.test', '4', '2', '$94,000'])
  })

  it('leaves the website empty when there is none', () => {
    setup()
    expect(within(row('Quillsoft')).getAllByRole('cell')[2]).toBeEmptyDOMElement()
  })

  it('searches the industry and website too', async () => {
    const user = setup()
    const search = screen.getByRole('searchbox', { name: 'Search organizations' })
    await user.type(search, 'software')
    expect(names()).toEqual(['Quillsoft'])
    await user.clear(search)
    await user.type(search, 'www.bright')
    expect(names()).toEqual(['Brightline Logistics'])
  })

  it('opens an organization when its row is clicked', async () => {
    const user = setup()
    await user.click(within(row('Quillsoft')).getByText('Software'))
    expect(screen.getByRole('heading', { name: 'Organization page' })).toBeInTheDocument()
  })

  it('New organization opens the add form, and Cancel closes it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'New organization' }))
    const dialog = screen.getByRole('dialog', { name: 'New organization' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Edit opens the form with the organization in it', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit Brightline Logistics' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit organization' })
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Brightline Logistics')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Delete says its contacts and deals are kept, and the organization leaves the list', async () => {
    const requests = stubApi(({ method, path }) => {
      if (path === '/organizations/1/delete-impact') return jsonResponse({ contacts: 4, deals: 2 })
      if (method === 'DELETE') return new Response(null, { status: 204 })
      return jsonResponse([QUILLSOFT, JUNIPER])
    })
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Delete Brightline Logistics' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Brightline Logistics?' })
    expect(
      await within(dialog).findByText(
        "Its 4 contacts and 2 deals will be kept, with no organization. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('1–2 of 2')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(names()).toEqual(['Juniper & Co', 'Quillsoft'])
    expect(requests).toContainEqual({ method: 'DELETE', path: '/organizations/1', body: undefined })
  })

  it('with no organizations, says so and offers New organization', async () => {
    const user = setup({ organizations: [] })
    expect(screen.getByText('No organizations yet.')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'New organization' })
    expect(buttons).toHaveLength(2)
    await user.click(buttons[1])
    expect(screen.getByRole('dialog', { name: 'New organization' })).toBeInTheDocument()
  })

  it('shows grey placeholders while the organizations load', () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup({ organizations: null })
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the organizations couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(() => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return jsonResponse(ORGANIZATIONS)
    })
    const user = setup({ organizations: null })
    expect(await screen.findByText("Couldn't load the organizations.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Quillsoft' })).toBeInTheDocument()
  })
})

describe('Organizations for each role (RBAC.md, What each role sees)', () => {
  it('Read only sees the organizations with no New button and no Edit or Delete icons', () => {
    setup({ role: 'read_only' })
    expect(names()).toEqual(['Brightline Logistics', 'Juniper & Co', 'Quillsoft'])
    expect(screen.queryByRole('button', { name: 'New organization' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) / })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).not.toBeInTheDocument()
  })

  it('Read only sees an empty list as its sentence alone', () => {
    setup({ organizations: [], role: 'read_only' })
    expect(screen.getByText('No organizations yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New/ })).not.toBeInTheDocument()
  })

  it('Read and write sees New, and Edit and Delete on each row', () => {
    setup({ role: 'read_write' })
    expect(screen.getByRole('button', { name: 'New organization' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Edit / })).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: /^Delete / })).toHaveLength(3)
  })
})
