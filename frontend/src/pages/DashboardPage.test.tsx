import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keys } from '@/lib/queries'
import type { Dashboard } from '@/lib/types'
import { jsonResponse, makeDashboard, renderWithApp, stubApi, testClient } from '@/test/render'
import { DashboardPage } from './DashboardPage'

const PANELS = ['Open pipeline', 'Sales funnel', 'Revenue won', 'Deals closed', 'Follow-ups', 'Recent activity']

/** `dashboard` null: it hasn't loaded yet, so the page asks the server for it. */
function setup(dashboard: Dashboard | null = makeDashboard()) {
  const user = userEvent.setup()
  const client = testClient()
  if (dashboard) client.setQueryData(keys.dashboard, dashboard)
  renderWithApp(<DashboardPage />, client)
  return user
}

const subtitle = () => screen.getByRole('heading', { level: 1, name: 'Dashboard' }).nextElementSibling

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 14, 10, 0))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('DashboardPage (spec 5.3)', () => {
  it("is headed Dashboard, with the server's today", () => {
    setup(makeDashboard({ today: '2026-12-15' }))
    expect(subtitle()).toHaveTextContent('15 Dec 2026')
  })

  it('shows the figure tiles, then the panels in the order of the mockup', () => {
    setup()
    const order = [
      screen.getByRole('region', { name: 'Figures' }),
      ...PANELS.map((name) => screen.getByRole('region', { name })),
    ]
    order.slice(1).forEach((panel, i) => {
      expect(order[i].compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })

  it("shows grey placeholders while it loads, under the computer's today", () => {
    stubApi(() => new Promise<Response>(() => {}))
    setup(null)
    expect(subtitle()).toHaveTextContent('14 Dec 2026')
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it("says when the dashboard couldn't be loaded, and tries again", async () => {
    let answered = false
    stubApi(() => {
      if (!answered) {
        answered = true
        throw new TypeError('Failed to fetch')
      }
      return jsonResponse(makeDashboard())
    })
    const user = setup(null)
    expect(await screen.findByText("Couldn't load the dashboard.")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Sales funnel' })).toBeInTheDocument()
  })
})
