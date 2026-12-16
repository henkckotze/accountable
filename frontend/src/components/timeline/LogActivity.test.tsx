import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, makeActivity, renderWithApp, stubApi } from '@/test/render'
import { LogActivity } from './LogActivity'

/** The server's answer to a save. A response's body can be read only once, so each save gets its own. */
const saved = () => jsonResponse(makeActivity(9, { deal_id: 7 }))

function setup() {
  const user = userEvent.setup()
  renderWithApp(
    <>
      <LogActivity target={{ deal_id: 7 }} />
      <Toaster />
    </>,
  )
  return user
}

const form = () => screen.getByRole('form', { name: 'Log activity' })
const description = () => within(form()).getByLabelText('Description')
const time = () => within(form()).getByLabelText('Time')
const logButton = () => within(form()).getByRole('button', { name: 'Log activity' })

describe('LogActivity (spec 5.9)', () => {
  beforeEach(() => {
    // Date and the clock-following interval are faked; timeouts are real, so user-event works as usual.
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date(2026, 11, 15, 14, 30, 20))
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('starts as a note, happening now, with no follow-up', () => {
    setup()
    expect(within(form()).getByRole('radio', { name: 'Note' })).toHaveAttribute('aria-checked', 'true')
    expect(within(form()).getByLabelText('Happened')).toHaveTextContent('15 Dec 2026')
    expect(time()).toHaveValue('14:30')
    expect(within(form()).getByLabelText('Follow up on')).toHaveTextContent('No follow-up')
  })

  it('Happened follows the clock until the user changes it', async () => {
    const user = setup()
    act(() => vi.advanceTimersByTime(60_000))
    expect(time()).toHaveValue('14:31')

    await user.clear(time())
    await user.type(time(), '10:00')
    act(() => vi.advanceTimersByTime(60_000))
    expect(time()).toHaveValue('10:00')
  })

  it('saves on its record, timed by the server when Happened is left at now, then starts afresh', async () => {
    const requests = stubApi(saved)
    const user = setup()
    await user.click(within(form()).getByRole('radio', { name: 'Call' }))
    await user.type(description(), 'Agreed the start date')
    await user.click(logButton())

    expect(await screen.findByText('Activity logged')).toBeInTheDocument()
    expect(requests[0]).toEqual({
      method: 'POST',
      path: '/activities',
      body: {
        type: 'call',
        description: 'Agreed the start date',
        follow_up_date: null,
        follow_up_done: false,
        deal_id: 7,
      },
    })
    expect(description()).toHaveValue('')
    expect(within(form()).getByRole('radio', { name: 'Note' })).toHaveAttribute('aria-checked', 'true')
  })

  it('in the description, Enter starts a new line and Ctrl+Enter saves', async () => {
    const requests = stubApi(saved)
    const user = setup()
    await user.type(description(), 'Sent the quote{Enter}Waiting to hear back')
    expect(description()).toHaveValue('Sent the quote\nWaiting to hear back')
    expect(requests).toEqual([])

    await user.keyboard('{Control>}{Enter}{/Control}')
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ description: 'Sent the quote\nWaiting to hear back' })
  })

  it('Cmd+Enter saves too, as on a Mac', async () => {
    const requests = stubApi(saved)
    const user = setup()
    await user.type(description(), 'Sent the quote')
    await user.keyboard('{Meta>}{Enter}{/Meta}')
    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ description: 'Sent the quote' })
  })

  it('a Happened the user changed is sent, and the next activity starts at now again', async () => {
    const requests = stubApi(saved)
    const user = setup()
    await user.type(description(), 'Called back')
    await user.clear(time())
    await user.type(time(), '09:05')
    await user.click(logButton())

    await vi.waitFor(() => expect(requests).toHaveLength(1))
    expect(requests[0].body).toMatchObject({ occurred_at: new Date(2026, 11, 15, 9, 5).toISOString() })
    await vi.waitFor(() => expect(time()).toHaveValue('14:30'))
    act(() => vi.advanceTimersByTime(60_000))
    expect(time()).toHaveValue('14:31')
  })

  it('an empty description is refused with its message, and nothing is sent', async () => {
    const requests = stubApi(saved)
    const user = setup()
    await user.click(logButton())
    expect(await screen.findByText('Enter a description')).toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it("can't be sent twice while it saves", async () => {
    stubApi(() => new Promise<Response>(() => {}))
    const user = setup()
    await user.type(description(), 'Sent the quote')
    await user.click(logButton())
    await vi.waitFor(() => expect(logButton()).toBeDisabled())
  })

  it("puts the server's messages under their fields, or above the button", async () => {
    let errors: Record<string, string> = { description: 'Use 5,000 characters or fewer' }
    stubApi(() => jsonResponse({ errors }, 422))
    const user = setup()
    await user.type(description(), 'Sent the quote')
    await user.click(logButton())
    expect(await screen.findByText('Use 5,000 characters or fewer')).toBeInTheDocument()

    errors = { _: 'This deal no longer exists' }
    await user.click(logButton())
    expect(await within(form()).findByRole('alert')).toHaveTextContent('This deal no longer exists')
  })

  it('a save that fails says so and keeps what was typed', async () => {
    stubApi(() => jsonResponse({}, 500))
    const user = setup()
    await user.type(description(), 'Sent the quote')
    await user.click(logButton())
    expect(await screen.findByText("Couldn't save the activity. Try again.")).toBeInTheDocument()
    expect(description()).toHaveValue('Sent the quote')
  })
})
