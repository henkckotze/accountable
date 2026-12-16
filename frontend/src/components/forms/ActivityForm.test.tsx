import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Activity } from '@/lib/types'
import { jsonResponse, renderWithApp, stubApi } from '@/test/render'
import { ActivityForm } from './ActivityForm'

const CALL: Activity = {
  id: 5,
  type: 'call',
  contact_id: null,
  deal_id: 7,
  description: 'Talked through the renewal terms',
  occurred_at: '2026-12-14T07:15:00Z', // 09:15 in Johannesburg, where the tests run
  follow_up_date: '2026-12-18',
  follow_up_done: true,
}

function setup(props: Partial<Parameters<typeof ActivityForm>[0]> = {}) {
  const user = userEvent.setup()
  renderWithApp(<ActivityForm open onOpenChange={() => {}} {...props} />)
  return user
}

const time = () => screen.getByLabelText('Time') as HTMLInputElement
const typeRadio = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Type' })).getByRole('radio', { name })

/** Answers every request with the activity, and returns the spy to read what was sent. */
function stubFetch(answer: Activity = CALL) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(
    async () =>
      new Response(JSON.stringify({ ...answer, created_at: answer.occurred_at, updated_at: answer.occurred_at }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  )
}

function sentBody(spy: ReturnType<typeof stubFetch>) {
  const [, init] = spy.mock.calls[0]
  return JSON.parse(String(init?.body))
}

describe('ActivityForm', () => {
  beforeEach(() => {
    // Only Date is faked, so timers (and user-event) work as usual.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 14, 30, 20))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('a new activity is a note, Happened starts at now, and the cursor is in Description', () => {
    setup({ target: { deal_id: 7 } })
    expect(screen.getByRole('heading', { name: 'Log activity' })).toBeInTheDocument()
    expect(screen.getByLabelText('Description')).toHaveFocus()
    expect(typeRadio('Note')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Happened')).toHaveTextContent('15 Dec 2026')
    expect(time()).toHaveValue('14:30')
    expect(screen.getByLabelText('Follow up on')).toHaveTextContent('No follow-up')
  })

  it('a time in the future is refused with its message, and nothing is sent', async () => {
    const spy = stubFetch()
    const user = setup({ target: { deal_id: 7 } })
    await user.type(screen.getByLabelText('Description'), 'Sent the quote')
    await user.clear(time())
    await user.type(time(), '15:00')
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    expect(await screen.findByText("The time can't be in the future")).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('a new activity is saved on its record, at the time entered', async () => {
    const spy = stubFetch()
    const user = setup({ target: { deal_id: 7 } })
    await user.click(typeRadio('Call'))
    await user.type(screen.getByLabelText('Description'), 'Agreed the start date')
    await user.clear(time())
    await user.type(time(), '09:05')
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0][0]).toBe('/api/activities')
    expect(sentBody(spy)).toEqual({
      type: 'call',
      description: 'Agreed the start date',
      occurred_at: new Date(2026, 11, 15, 9, 5).toISOString(),
      follow_up_date: null,
      follow_up_done: false,
      deal_id: 7,
    })
  })

  it('a new activity left at now is sent without a time, so the server times it to the second', async () => {
    const spy = stubFetch()
    const user = setup({ target: { deal_id: 7 } })
    await user.type(screen.getByLabelText('Description'), 'Signed the contract')
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(sentBody(spy)).not.toHaveProperty('occurred_at')
  })

  it('an edit that leaves Happened alone keeps the time, seconds and all', async () => {
    const spy = stubFetch()
    const user = setup({ activity: { ...CALL, occurred_at: '2026-12-14T07:15:42.123456Z' } })
    await user.type(screen.getByLabelText('Description'), ' and the price')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    const body = sentBody(spy)
    expect(body.description).toBe('Talked through the renewal terms and the price')
    expect(body).not.toHaveProperty('occurred_at')
  })

  it('an edit that changes Happened sends the new time', async () => {
    const spy = stubFetch()
    const user = setup({ activity: CALL })
    await user.clear(time())
    await user.type(time(), '10:45')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(sentBody(spy).occurred_at).toBe(new Date(2026, 11, 14, 10, 45).toISOString())
  })

  it('another day chosen for Happened is sent, at the time shown', async () => {
    const spy = stubFetch()
    const user = setup({ target: { deal_id: 7 } })
    await user.type(screen.getByLabelText('Description'), 'Sent the quote')
    await user.click(screen.getByLabelText('Happened'))
    await user.click(screen.getByRole('button', { name: /December 14th, 2026/ }))
    expect(screen.getByLabelText('Happened')).toHaveTextContent('14 Dec 2026')
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(sentBody(spy).occurred_at).toBe(new Date(2026, 11, 14, 14, 30).toISOString())
  })

  it("the server's message about the time goes under Happened, for both its fields", async () => {
    const message = "The time can't be in the future"
    stubApi(() => jsonResponse({ errors: { occurred_at: message } }, 422))
    const user = setup({ target: { deal_id: 7 } })
    await user.type(screen.getByLabelText('Description'), 'Sent the quote')
    await user.click(screen.getByRole('button', { name: 'Log activity' }))
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByLabelText('Happened')).toHaveAccessibleDescription(message)
    expect(time()).toHaveAccessibleDescription(message)
    expect(time()).toHaveAttribute('aria-invalid', 'true')
  })

  it('unticking Follow-up done is saved', async () => {
    const spy = stubFetch()
    const user = setup({ activity: CALL })
    expect(screen.getByLabelText('Description')).toHaveFocus()
    await user.click(screen.getByRole('checkbox', { name: 'Follow-up done' }))
    expect(screen.getByRole('checkbox', { name: 'Follow-up done' })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(sentBody(spy)).toMatchObject({ follow_up_date: '2026-12-18', follow_up_done: false })
  })

  it('editing shows the activity, and clearing the follow-up date clears done', async () => {
    const spy = stubFetch()
    const user = setup({ activity: CALL })
    expect(screen.getByRole('heading', { name: 'Edit activity' })).toBeInTheDocument()
    expect(typeRadio('Call')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Description')).toHaveValue('Talked through the renewal terms')
    expect(screen.getByLabelText('Happened')).toHaveTextContent('14 Dec 2026')
    expect(time()).toHaveValue('09:15')
    expect(screen.getByRole('checkbox', { name: 'Follow-up done' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Clear the date' }))
    expect(screen.queryByRole('checkbox', { name: 'Follow-up done' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await vi.waitFor(() => expect(spy).toHaveBeenCalled())
    expect(spy.mock.calls[0][0]).toBe('/api/activities/5')
    expect(sentBody(spy)).toMatchObject({ follow_up_date: null, follow_up_done: false })
  })
})
