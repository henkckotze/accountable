import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { keys, type RecordKind } from '@/lib/queries'
import type { Role, TimelineEntry } from '@/lib/types'
import {
  JORDAN,
  jsonResponse,
  makeActivity,
  makeTimelineEntry,
  renderWithApp,
  seedTimeline,
  stubApi,
  testClient,
} from '@/test/render'
import { Timeline } from './Timeline'

const DEAL = { id: 7, name: 'Brightline renewal' }
const SARAH = { id: 3, name: 'Sarah Chen' }

// Times are in UTC; the tests run in Johannesburg, two hours ahead.
const CALL = makeTimelineEntry('activity', 5, {
  deal: DEAL,
  contact: SARAH,
  activity: makeActivity(5, {
    type: 'call',
    deal_id: 7,
    description: 'Agreed the start date',
    occurred_at: '2026-12-14T07:15:00Z',
    follow_up_date: '2026-12-18',
  }),
})
const NOTE = makeTimelineEntry('activity', 6, {
  contact: SARAH,
  activity: makeActivity(6, { contact_id: 3, description: 'Prefers email', occurred_at: '2026-12-13T08:00:00Z' }),
})
const MOVED = makeTimelineEntry('stage_changed', 2, {
  deal: DEAL,
  contact: SARAH,
  occurred_at: '2026-12-12T12:30:00Z',
  from_stage: 'proposal',
  to_stage: 'negotiation',
})
const CUSTOMER = makeTimelineEntry('became_customer', 1, {
  contact: SARAH,
  occurred_at: '2026-12-11T10:00:00Z',
  deal_name: 'Brightline renewal',
})

function setup(kind: RecordKind, id: number, entries?: TimelineEntry[], role: Role = 'admin') {
  const user = userEvent.setup()
  const client = testClient({ role })
  if (entries) seedTimeline(client, kind, id, entries)
  renderWithApp(
    <>
      <Timeline kind={kind} id={id} />
      <Toaster />
    </>,
    client,
  )
  return { user, client }
}

const entries = () => within(screen.getByRole('list', { name: 'Timeline entries' })).getAllByRole('listitem')
const page = (entries: TimelineEntry[], has_more = false) => jsonResponse({ entries, has_more })

describe('Timeline (spec 3, Timelines and 5.9)', () => {
  beforeEach(() => {
    // Only Date is faked, so timers (and user-event) work as usual.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 14, 30))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shows the entries in the order the API sends them, newest first', () => {
    setup('contacts', 3, [CALL, NOTE, MOVED, CUSTOMER])
    const [call, note, moved, customer] = entries()
    expect(call).toHaveTextContent('Call: Agreed the start date')
    expect(call).toHaveTextContent('14 Dec 2026, 09:15')
    expect(note).toHaveTextContent('Note: Prefers email')
    expect(moved).toHaveTextContent('Moved from Proposal to Negotiation')
    expect(moved).toHaveTextContent('12 Dec 2026, 14:30')
    expect(customer).toHaveTextContent('Became a customer when Brightline renewal was won')
  })

  it('says who logged each activity, after when, and no one on the entries the app recorded', () => {
    const byJordan = makeTimelineEntry('activity', 8, {
      contact: SARAH,
      activity: makeActivity(8, { contact_id: 3, description: 'Sent the contract', created_by: JORDAN }),
    })
    const older = makeTimelineEntry('activity', 9, {
      contact: SARAH,
      activity: makeActivity(9, { contact_id: 3, description: 'Met at the expo', created_by: null }),
    })
    setup('contacts', 3, [CALL, byJordan, older, MOVED])
    const [call, jordan, before, moved] = entries()
    expect(call).toHaveTextContent('14 Dec 2026, 09:15·Logged by Maya Ortiz·on Brightline renewal')
    expect(jordan).toHaveTextContent('Logged by jordan@accountable.example')
    expect(before).not.toHaveTextContent('Logged by')
    expect(moved).not.toHaveTextContent('Logged by')
  })

  it("labels an entry from another record with it, as a link, and leaves the page's own unlabelled", () => {
    setup('contacts', 3, [CALL, NOTE])
    const [call, note] = entries()
    expect(within(call).getByRole('link', { name: 'on Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(note).queryByRole('link')).not.toBeInTheDocument()
  })

  it("on an organization's page, a contact's entry is labelled with the contact", () => {
    setup('organizations', 1, [NOTE])
    expect(within(entries()[0]).getByRole('link', { name: 'with Sarah Chen' })).toHaveAttribute('href', '/contacts/3')
  })

  it("on the deal's own page, its entries have no label", () => {
    setup('deals', 7, [CALL, MOVED])
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it("shows an activity's follow-up, and none when it has no follow-up", () => {
    setup('deals', 7, [CALL, NOTE])
    const [call, note] = entries()
    expect(within(call).getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' })).not.toBeChecked()
    expect(within(note).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('marks an overdue follow-up, going by the computer’s date', () => {
    const overdue = { ...CALL, activity: { ...CALL.activity!, follow_up_date: '2026-12-14' } }
    setup('deals', 7, [overdue])
    expect(within(entries()[0]).getByText('Overdue')).toBeInTheDocument()
  })

  it('a timeline with no entries says so', () => {
    setup('deals', 7, [])
    expect(screen.getByText('No activity yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })

  it('shows nothing to read while it loads, then the entries', async () => {
    let answer: (response: Response) => void = () => {}
    const requests = stubApi(() => new Promise<Response>((resolve) => (answer = resolve)))
    setup('deals', 7)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.queryByText('No activity yet.')).not.toBeInTheDocument()
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0]).toMatchObject({ method: 'GET', path: '/deals/7/timeline?limit=50&offset=0' })
    answer(page([CALL]))
    expect(await screen.findByRole('list', { name: 'Timeline entries' })).toHaveTextContent('Agreed the start date')
  })

  it("says when it couldn't load, and Try again loads it", async () => {
    let fails = true
    stubApi(() => (fails ? jsonResponse({ detail: 'Not found' }, 404) : page([CALL])))
    const { user } = setup('deals', 7)
    expect(await screen.findByText("Couldn't load the timeline.")).toBeInTheDocument()
    fails = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('list', { name: 'Timeline entries' })).toHaveTextContent('Agreed the start date')
  })

  it('Show more loads the next 50, and goes once there are no more', async () => {
    let answer: (response: Response) => void = () => {}
    const requests = stubApi(() => new Promise<Response>((resolve) => (answer = resolve)))
    const client = testClient()
    client.setQueryData(keys.timeline('deals', 7), { pages: [{ entries: [CALL], has_more: true }], pageParams: [0] })
    const user = userEvent.setup()
    renderWithApp(<Timeline kind="deals" id={7} />, client)

    await user.click(screen.getByRole('button', { name: 'Show more' }))
    expect(screen.getByRole('button', { name: 'Loading' })).toBeDisabled()
    expect(requests).toEqual([{ method: 'GET', path: '/deals/7/timeline?limit=50&offset=50', body: undefined }])
    answer(page([MOVED]))
    await vi.waitFor(() => expect(entries()).toHaveLength(2))
    expect(entries()[1]).toHaveTextContent('Moved from Proposal to Negotiation')
    expect(screen.queryByRole('button', { name: /Show more|Loading/ })).not.toBeInTheDocument()
  })

  it('Edit and Delete appear on keyboard focus, each with a tooltip', async () => {
    const { user } = setup('deals', 7, [CALL])
    await user.tab()
    expect(screen.getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Edit this call' })).toHaveFocus()
    expect(await screen.findByRole('tooltip', { name: 'Edit' })).toBeInTheDocument()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Delete this call' })).toHaveFocus()
    expect(await screen.findByRole('tooltip', { name: 'Delete' })).toBeInTheDocument()
  })

  it('Read only sees each activity and its follow-up date, with no Edit, Delete or checkbox', () => {
    setup('deals', 7, [CALL, NOTE], 'read_only')
    const [call] = entries()
    expect(call).toHaveTextContent('Call: Agreed the start date')
    expect(within(call).getByText('Follow up 18 Dec 2026')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) this/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('Read and write sees Edit, Delete and the checkbox', () => {
    setup('deals', 7, [CALL], 'read_write')
    expect(screen.getByRole('button', { name: 'Edit this call' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete this call' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' })).toBeInTheDocument()
  })

  it('Edit opens the activity in the edit form, and Cancel closes it', async () => {
    const { user } = setup('deals', 7, [CALL])
    await user.click(screen.getByRole('button', { name: 'Edit this call' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit activity' })
    expect(within(dialog).getByLabelText('Description')).toHaveValue('Agreed the start date')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('Delete asks first, then deletes the activity, says so, and the timeline reloads', async () => {
    const requests = stubApi(({ method }) => (method === 'DELETE' ? new Response(null, { status: 204 }) : page([])))
    const { user } = setup('deals', 7, [CALL])
    await user.click(screen.getByRole('button', { name: 'Delete this call' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent("Delete this call?This can't be undone.")
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Call deleted')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await screen.findByText('No activity yet.')).toBeInTheDocument()
    expect(requests[0]).toMatchObject({ method: 'DELETE', path: '/activities/5' })
  })

  it('a delete that fails says so and keeps the question open; Cancel closes it', async () => {
    stubApi(() => jsonResponse({}, 500))
    const { user } = setup('deals', 7, [CALL])
    await user.click(screen.getByRole('button', { name: 'Delete this call' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText("Couldn't delete the call. Try again.")).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(entries()).toHaveLength(1)
  })

  it('a follow-up ticked done stays done once the timeline has reloaded', async () => {
    const done = { ...CALL, activity: { ...CALL.activity!, follow_up_done: true } }
    const requests = stubApi(({ method }) => (method === 'PATCH' ? jsonResponse(done.activity) : page([done])))
    const { user } = setup('deals', 7, [CALL])
    await user.click(screen.getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' }))
    await vi.waitFor(() => expect(requests.map((r) => r.method)).toEqual(['PATCH', 'GET']))
    expect(await screen.findByText('Done')).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' })).toBeChecked()
  })
})
