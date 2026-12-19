import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RecordKind } from '@/lib/queries'
import type { Role } from '@/lib/types'
import { jsonResponse, makeActivity, renderWithApp, seedTimeline, stubApi, testClient } from '@/test/render'
import { RecordTimeline } from './RecordTimeline'

function setup(kind: RecordKind, id: number, canLog?: boolean, role: Role = 'admin') {
  const user = userEvent.setup()
  const client = testClient({ role })
  seedTimeline(client, kind, id)
  renderWithApp(<RecordTimeline kind={kind} id={id} canLog={canLog} />, client)
  return user
}

const panel = () => screen.getByRole('region', { name: 'Timeline' })

/** Saves the activity, then answers the timeline's reload with an empty page. */
function stubServer() {
  return stubApi(({ method, body }) =>
    method === 'POST' ? jsonResponse(makeActivity(9, body as object)) : jsonResponse({ entries: [], has_more: false }),
  )
}

async function logANote(user: ReturnType<typeof userEvent.setup>) {
  const form = within(panel()).getByRole('form', { name: 'Log activity' })
  await user.type(within(form).getByLabelText('Description'), 'Prefers email')
  await user.click(within(form).getByRole('button', { name: 'Log activity' }))
}

describe('RecordTimeline (spec 5.4 to 5.6)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it("a contact's timeline has Log activity at the top, and logs on the contact", async () => {
    const requests = stubServer()
    const user = setup('contacts', 3, true)
    expect(within(panel()).getByText('No activity yet.')).toBeInTheDocument()
    await logANote(user)
    await vi.waitFor(() => expect(requests[0]).toMatchObject({ method: 'POST', path: '/activities' }))
    expect(requests[0].body).toMatchObject({ description: 'Prefers email', contact_id: 3 })
    expect(requests[0].body).not.toHaveProperty('deal_id')
  })

  it("a deal's timeline logs on the deal", async () => {
    const requests = stubServer()
    const user = setup('deals', 7, true)
    await logANote(user)
    await vi.waitFor(() => expect(requests[0]).toMatchObject({ method: 'POST', path: '/activities' }))
    expect(requests[0].body).toMatchObject({ description: 'Prefers email', deal_id: 7 })
    expect(requests[0].body).not.toHaveProperty('contact_id')
  })

  it("an organization's timeline has no Log activity", () => {
    setup('organizations', 1)
    expect(within(panel()).queryByRole('form', { name: 'Log activity' })).not.toBeInTheDocument()
    expect(within(panel()).getByText('No activity yet.')).toBeInTheDocument()
  })

  it.each<RecordKind>(['contacts', 'deals'])('Read only sees the %s timeline without Log activity', (kind) => {
    setup(kind, 3, true, 'read_only')
    expect(within(panel()).getByText('No activity yet.')).toBeInTheDocument()
    expect(within(panel()).queryByRole('form', { name: 'Log activity' })).not.toBeInTheDocument()
  })
})
