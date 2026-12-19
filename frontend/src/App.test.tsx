import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { ContactDetail, OrganizationDetail } from '@/lib/types'
import {
  makeContact,
  makeDashboard,
  makeDeal,
  makeOrganization,
  renderWithApp,
  seedTimeline,
  testClient,
  addedBy,
} from '@/test/render'
import { layOutBoard } from '@/test/board'
import App from './App'

const BRIGHTLINE = makeOrganization(1, 'Brightline Logistics')
const SARAH = makeContact(1, 'Sarah Chen', { id: 1, name: 'Brightline Logistics' })
const RENEWAL = makeDeal(7, 'Brightline renewal')

/** Every page's data, already loaded, so any address shows its page without asking the server. */
function loadedClient() {
  const client = testClient({ contacts: [SARAH], organizations: [BRIGHTLINE] })
  client.setQueryData(keys.dashboard, makeDashboard())
  client.setQueryData(keys.list('deals'), [RENEWAL])
  const organization: OrganizationDetail = {
    ...BRIGHTLINE,
    contacts: [SARAH],
    deals: [RENEWAL],
    expected_revenue: 0,
    revenue_won: 0,
    ...addedBy(),
  }
  const contact: ContactDetail = { ...SARAH, deals: [RENEWAL], ...addedBy() }
  client.setQueryData(keys.record('organizations', 1), organization)
  client.setQueryData(keys.record('contacts', 1), contact)
  client.setQueryData(keys.record('deals', 7), RENEWAL)
  seedTimeline(client, 'organizations', 1)
  seedTimeline(client, 'contacts', 1)
  seedTimeline(client, 'deals', 7)
  return client
}

function setup(address: string) {
  const user = userEvent.setup()
  renderWithApp(<App />, loadedClient(), address)
  return user
}

// The pipeline's board needs a layout, which jsdom doesn't do.
beforeEach(() => layOutBoard())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const sections = () => screen.getByRole('navigation', { name: 'Sections' })
const section = (name: string) => within(sections()).getByRole('link', { name })
const pageTitle = () => screen.getByRole('heading', { level: 1 })

describe('App (spec 5.1)', () => {
  it.each([
    ['/', 'Dashboard', 'Dashboard'],
    ['/organizations', 'Organizations', 'Organizations'],
    ['/organizations/1', 'Brightline Logistics', 'Organizations'],
    ['/contacts', 'Contacts', 'Contacts'],
    ['/contacts/1', 'Sarah Chen', 'Contacts'],
    ['/deals', 'Deals', 'Deals'],
    ['/deals/7', 'Brightline renewal', 'Deals'],
    ['/pipeline', 'Pipeline', 'Pipeline'],
  ])('%s shows %s, with %s as the current section', (address, title, current) => {
    setup(address)
    expect(pageTitle()).toHaveTextContent(title)
    expect(section(current)).toHaveAttribute('aria-current', 'page')
    const others = within(sections())
      .getAllByRole('link')
      .filter((link) => link.textContent !== current)
    for (const link of others) expect(link).not.toHaveAttribute('aria-current')
  })

  it('the top bar holds the wordmark, the five sections and, for an admin, Users', () => {
    setup('/')
    expect(screen.getByRole('link', { name: 'Accountable' })).toHaveAttribute('href', '/')
    expect(
      within(sections())
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Dashboard', '/'],
      ['Organizations', '/organizations'],
      ['Contacts', '/contacts'],
      ['Deals', '/deals'],
      ['Pipeline', '/pipeline'],
      ['Users', '/admin/users'],
    ])
  })

  it('moves between sections from the top bar, and back to the dashboard from the wordmark', async () => {
    const user = setup('/')
    await user.click(section('Deals'))
    expect(pageTitle()).toHaveTextContent('Deals')
    expect(section('Deals')).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('link', { name: 'Accountable' }))
    expect(pageTitle()).toHaveTextContent('Dashboard')
    expect(section('Dashboard')).toHaveAttribute('aria-current', 'page')
  })

  it("an address that isn't in the app says so, with a way to the dashboard", async () => {
    const user = setup('/reports')
    expect(pageTitle()).toHaveTextContent("This page doesn't exist.")
    await user.click(screen.getByRole('link', { name: 'Go to the dashboard' }))
    expect(pageTitle()).toHaveTextContent('Dashboard')
  })
})
