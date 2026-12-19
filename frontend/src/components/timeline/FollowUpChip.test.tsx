import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Activity, Role } from '@/lib/types'
import { jsonResponse, makeActivity, renderWithApp, stubApi, testClient } from '@/test/render'
import { FollowUpChip } from './FollowUpChip'

const TODAY = '2026-12-15'

function setup(over: Partial<Activity> = {}, role: Role = 'admin') {
  const user = userEvent.setup()
  const activity = makeActivity(5, { deal_id: 7, follow_up_date: '2026-12-18', ...over })
  renderWithApp(
    <>
      <FollowUpChip activity={activity} today={TODAY} />
      <Toaster />
    </>,
    testClient({ role }),
  )
  return user
}

const checkbox = (date = '18 Dec 2026') => screen.getByRole('checkbox', { name: `Follow-up on ${date} done` })

describe('FollowUpChip (spec 5.9)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('a follow-up in the next days shows its date, not ticked', () => {
    setup()
    expect(screen.getByText('Follow up 18 Dec 2026')).toBeInTheDocument()
    expect(checkbox()).not.toBeChecked()
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument()
  })

  it('a follow-up due today is due, not overdue', () => {
    setup({ follow_up_date: TODAY })
    expect(screen.getByText('Follow up 15 Dec 2026')).toBeInTheDocument()
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument()
  })

  it('an overdue follow-up says Overdue beside its date', () => {
    setup({ follow_up_date: '2026-12-14' })
    expect(screen.getByText('Follow up 14 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
  })

  it('a done follow-up reads Done, ticked, even when its date has passed', () => {
    setup({ follow_up_date: '2026-12-14', follow_up_done: true })
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(checkbox('14 Dec 2026')).toBeChecked()
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument()
  })

  it('an activity with no follow-up shows no chip', () => {
    setup({ follow_up_date: null })
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('ticking it shows Done at once, while it saves', async () => {
    const requests = stubApi(() => new Promise<Response>(() => {}))
    const user = setup()
    await user.click(checkbox())
    expect(checkbox()).toBeChecked()
    expect(screen.getByText('Done')).toBeInTheDocument()
    expect(requests).toEqual([{ method: 'PATCH', path: '/activities/5', body: { follow_up_done: true } }])
  })

  it('unticking a done follow-up undoes Done', async () => {
    const requests = stubApi(() => new Promise<Response>(() => {}))
    const user = setup({ follow_up_done: true })
    await user.click(checkbox())
    expect(checkbox()).not.toBeChecked()
    expect(screen.getByText('Follow up 18 Dec 2026')).toBeInTheDocument()
    expect(requests).toEqual([{ method: 'PATCH', path: '/activities/5', body: { follow_up_done: false } }])
  })

  it('when the save fails, the tick goes back and a message says so', async () => {
    stubApi(() => jsonResponse({}, 500))
    const user = setup()
    await user.click(checkbox())
    expect(await screen.findByText("Couldn't save the activity. Try again.")).toBeInTheDocument()
    expect(checkbox()).not.toBeChecked()
    expect(screen.getByText('Follow up 18 Dec 2026')).toBeInTheDocument()
  })

  it.each<[string, Partial<Activity>, string]>([
    ['in the next days', {}, 'Follow up 18 Dec 2026'],
    ['overdue', { follow_up_date: '2026-12-14' }, 'Overdue'],
    ['done', { follow_up_done: true }, 'Done'],
  ])('Read only sees a follow-up %s as its label alone, with no checkbox', (_name, over, label) => {
    setup(over, 'read_only')
    expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
