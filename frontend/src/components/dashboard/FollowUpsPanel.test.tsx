import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast, Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { keys, useDashboard } from '@/lib/queries'
import type { Dashboard, FollowUp, Role } from '@/lib/types'
import { makeDashboard, renderWithApp, testClient } from '@/test/render'
import { FollowUpsPanel } from './FollowUpsPanel'

const SARAH = { id: 3, name: 'Sarah Chen' }

const callSarah: FollowUp = {
  id: 5,
  type: 'call',
  description: 'Call Sarah about the renewal',
  follow_up_date: '2026-12-10',
  deal: { id: 7, name: 'Brightline renewal' },
  contact: SARAH,
}
const sendCaseStudy: FollowUp = {
  id: 6,
  type: 'email',
  description: 'Send the case study',
  follow_up_date: '2026-12-12',
  deal: null,
  contact: SARAH,
}
const checkOrder: FollowUp = {
  id: 8,
  type: 'note',
  description: 'Check the signed order',
  follow_up_date: '2026-12-18',
  deal: null,
  contact: { id: 4, name: 'Tom Price' },
}

const withFollowUps = (overdue: FollowUp[], dueSoon: FollowUp[]): Dashboard =>
  makeDashboard({ follow_ups: { overdue, due_soon: dueSoon } })

/** The panel as the dashboard shows it: from the loaded dashboard, so a change shows at once. */
function DashboardFollowUps() {
  const { data } = useDashboard()
  return data ? <FollowUpsPanel followUps={data.follow_ups} /> : null
}

/**
 * Shows the panel with `dashboard` loaded. The server answers each save with the status in `saves`,
 * in turn, and a reload with what `serverDashboard` says it holds by then.
 */
function setup(
  dashboard: Dashboard,
  saves: (number | Promise<number>)[] = [200],
  serverDashboard = () => dashboard,
  role: Role = 'admin',
) {
  const answers = [...saves]
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') return new Response('{}', { status: await (answers.shift() ?? 200) })
    if (url === '/api/dashboard') return Response.json(serverDashboard())
    throw new Error(`Unexpected request: ${url}`)
  })
  vi.stubGlobal('fetch', fetch)
  const client = testClient({ role })
  client.setQueryData(keys.dashboard, dashboard)
  renderWithApp(
    <>
      <DashboardFollowUps />
      <Toaster />
    </>,
    client,
  )
  const saved = () =>
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'PATCH')
      .map(([url, init]) => [url, JSON.parse(String(init?.body))])
  return { user: userEvent.setup(), saved }
}

const group = (name: string) => screen.getByRole('region', { name })
const markDone = (description: string) => screen.getByRole('checkbox', { name: `Mark done: ${description}` })

describe('FollowUpsPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    // Messages outlive the Toaster that showed them; a new one would show them again.
    toast.dismiss()
  })

  it('says so when nothing is due in the next 7 days', () => {
    setup(withFollowUps([], []))
    expect(screen.getByRole('region', { name: 'Follow-ups' })).toHaveTextContent('No follow-ups due in the next 7 days')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('shows Overdue beside Next 7 days, each with its count and its follow-ups in order', () => {
    setup(withFollowUps([callSarah, sendCaseStudy], [checkOrder]))
    const overdue = group('Overdue')
    expect(within(overdue).getByText('2')).toBeInTheDocument()
    expect(
      within(overdue)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Call: Call Sarah about the renewalBrightline renewal10 Dec 2026',
      'Email: Send the case studySarah Chen12 Dec 2026',
    ])
    const soon = group('Next 7 days')
    expect(within(soon).getByText('1')).toBeInTheDocument()
    expect(within(soon).getByRole('listitem')).toHaveTextContent('Note: Check the signed orderTom Price18 Dec 2026')
  })

  it('links each follow-up to its deal, or to its contact when it has no deal', () => {
    setup(withFollowUps([callSarah, sendCaseStudy], []))
    expect(screen.getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(screen.getByRole('link', { name: 'Sarah Chen' })).toHaveAttribute('href', '/contacts/3')
  })

  it('says when one group has nothing in it', () => {
    setup(withFollowUps([], [checkOrder]))
    expect(group('Overdue')).toHaveTextContent('Nothing overdue.')
    expect(group('Overdue')).toHaveTextContent('0')
  })

  it('says when nothing is due soon but some are overdue', () => {
    setup(withFollowUps([callSarah], []))
    expect(group('Next 7 days')).toHaveTextContent('Nothing due in the next 7 days.')
  })

  it('ticking a follow-up removes it at once, saves it as done and then offers Undo', async () => {
    let answerSave: (status: number) => void = () => {}
    const save = new Promise<number>((resolve) => (answerSave = resolve))
    const after = withFollowUps([sendCaseStudy], [checkOrder])
    const { user, saved } = setup(withFollowUps([callSarah, sendCaseStudy], [checkOrder]), [save], () => after)
    await user.click(markDone('Call Sarah about the renewal'))
    // Gone before the server has answered.
    expect(screen.queryByText('Call Sarah about the renewal')).not.toBeInTheDocument()
    expect(within(group('Overdue')).getByText('1')).toBeInTheDocument()
    expect(saved()).toEqual([['/api/activities/5', { follow_up_done: true }]])
    expect(screen.queryByText('Follow-up marked done')).not.toBeInTheDocument()
    answerSave(200)
    expect(await screen.findByText('Follow-up marked done')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('Undo marks it not done again, and it comes back', async () => {
    const before = withFollowUps([callSarah], [])
    let server = withFollowUps([], [])
    const { user, saved } = setup(before, [200, 200], () => server)
    await user.click(markDone('Call Sarah about the renewal'))
    expect(await screen.findByText('No follow-ups due in the next 7 days')).toBeInTheDocument()
    server = before
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Call Sarah about the renewal')).toBeInTheDocument()
    expect(saved()).toEqual([
      ['/api/activities/5', { follow_up_done: true }],
      ['/api/activities/5', { follow_up_done: false }],
    ])
  })

  it("puts it back and says so when it couldn't be saved", async () => {
    const { user } = setup(withFollowUps([callSarah], []), [500])
    await user.click(markDone('Call Sarah about the renewal'))
    expect(await screen.findByText("Couldn't mark the follow-up done. Try again.")).toBeInTheDocument()
    expect(await screen.findByText('Call Sarah about the renewal')).toBeInTheDocument()
    expect(screen.queryByText('Follow-up marked done')).not.toBeInTheDocument()
  })

  it("says so when Undo couldn't be saved", async () => {
    const { user } = setup(withFollowUps([callSarah], []), [200, 500], () => withFollowUps([], []))
    await user.click(markDone('Call Sarah about the renewal'))
    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await screen.findByText("Couldn't undo. Try again.")).toBeInTheDocument()
  })

  it('Read only sees the follow-ups with no checkboxes', () => {
    const dashboard = withFollowUps([callSarah], [checkOrder])
    setup(dashboard, [], () => dashboard, 'read_only')
    expect(within(group('Overdue')).getByText('Call Sarah about the renewal')).toBeInTheDocument()
    expect(within(group('Next 7 days')).getByText('Check the signed order')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('Read and write can tick a follow-up done', () => {
    const dashboard = withFollowUps([callSarah], [])
    setup(dashboard, [], () => dashboard, 'read_write')
    expect(markDone('Call Sarah about the renewal')).toBeInTheDocument()
  })
})
