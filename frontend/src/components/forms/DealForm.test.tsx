import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, todayString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import {
  jsonResponse,
  makeContact,
  makeDeal,
  makeOrganization,
  renderWithApp,
  stubApi,
  testClient,
} from '@/test/render'
import { DealForm } from './DealForm'

const BRIGHTLINE = makeOrganization(1, 'Brightline Logistics')
const QUILLSOFT = makeOrganization(2, 'Quillsoft')
const SARAH = makeContact(1, 'Sarah Chen', { id: 1, name: 'Brightline Logistics' })
const SAM = makeContact(2, 'Sam Whitaker', null)

const RENEWAL = makeDeal(7, 'Brightline renewal', {
  organization_id: 1,
  organization: { id: 1, name: 'Brightline Logistics' },
  stage: 'qualified',
  value: 64000,
  probability: 30,
})

type Props = Partial<Parameters<typeof DealForm>[0]>

/** The form as a page opens it: closing it (Cancel, Esc or a save) takes it away. */
function OpenedDealForm(props: Props) {
  const [open, setOpen] = useState(true)
  return <DealForm {...props} open={open} onOpenChange={setOpen} />
}

function setup(props: Props = {}) {
  const user = userEvent.setup()
  const client = testClient({ contacts: [SARAH, SAM], organizations: [BRIGHTLINE, QUILLSOFT] })
  renderWithApp(
    <>
      <OpenedDealForm {...props} />
      <Toaster />
    </>,
    client,
  )
  return user
}

/** Saves answer with `saved`; the lists reloaded after a save answer as before. */
function stubSaves(saved: () => Response | Promise<Response>) {
  const requests = stubApi(({ method, path }) => {
    if (method !== 'GET') return saved()
    return jsonResponse(path === '/contacts' ? [SARAH, SAM] : [BRIGHTLINE, QUILLSOFT])
  })
  return () => requests.filter((request) => request.method !== 'GET')
}

const probability = () => screen.getByLabelText('Probability') as HTMLInputElement
const closeDate = () => screen.getByLabelText('Close date')
const stage = (name: string) => within(screen.getByRole('radiogroup', { name: 'Stage' })).getByRole('radio', { name })

async function pick(user: ReturnType<typeof userEvent.setup>, field: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }))
  await user.click(screen.getByRole('option', { name: new RegExp(option) }))
}

/** Fills in what a new deal needs: a name, a main contact and a value. */
async function fillNewDeal(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Warehouse handhelds')
  await pick(user, 'Main contact', 'Sarah Chen')
  await user.type(screen.getByLabelText('Value'), '24,500')
}

describe('DealForm', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('a new deal starts at New, 10%, closing 30 days ahead, with the cursor in Name', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'New deal' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(stage('New')).toHaveAttribute('aria-checked', 'true')
    expect(probability()).toHaveValue('10')
    expect(closeDate()).toHaveTextContent(formatDate(addDays(todayString(), 30)))
    expect(screen.getByRole('button', { name: 'Add deal' })).toBeInTheDocument()
  })

  it('choosing a stage fills in its probability', async () => {
    const user = setup()
    await user.click(stage('Proposal'))
    expect(probability()).toHaveValue('50')
    await user.click(stage('Negotiation'))
    expect(probability()).toHaveValue('75')
  })

  it('a probability typed by hand stays until the stage changes', async () => {
    const user = setup()
    await user.clear(probability())
    await user.type(probability(), '35')
    await user.type(screen.getByLabelText('Name'), 'Fleet tablets')
    expect(probability()).toHaveValue('35')
    await user.click(stage('Qualified'))
    expect(probability()).toHaveValue('25')
  })

  it('Won or Lost fills in today as the close date', async () => {
    const user = setup()
    await user.click(stage('Won'))
    expect(probability()).toHaveValue('100')
    expect(closeDate()).toHaveTextContent(formatDate(todayString()))
    await user.click(stage('Lost'))
    expect(probability()).toHaveValue('0')
    expect(closeDate()).toHaveTextContent(formatDate(todayString()))
  })

  it('picking a main contact fills an empty organization with theirs', async () => {
    const user = setup()
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('No organization')
    await pick(user, 'Main contact', 'Sarah Chen')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Brightline Logistics')
  })

  it('picking a main contact with no organization leaves the organization empty', async () => {
    const user = setup()
    await pick(user, 'Main contact', 'Sam Whitaker')
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveTextContent('Sam Whitaker')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('No organization')
  })

  it('picking a main contact leaves a chosen organization alone', async () => {
    const user = setup()
    await pick(user, 'Organization', 'Quillsoft')
    await pick(user, 'Main contact', 'Sarah Chen')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Quillsoft')
  })

  it('shows the messages in spec 5.8 when saving', async () => {
    const user = setup()
    await user.clear(probability())
    await user.type(probability(), '150')
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByText('Enter a name')).toBeInTheDocument()
    expect(screen.getByText('Choose a main contact')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveAccessibleDescription('Choose a main contact')
    expect(screen.getByText('Enter a value of $0 or more')).toBeInTheDocument()
    expect(screen.getByText('Enter a probability from 0% to 100%')).toBeInTheDocument()
  })

  it('refuses values out of range', async () => {
    const user = setup()
    const value = screen.getByLabelText('Value')
    await user.type(value, '-5')
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByText('Enter a value of $0 or more')).toBeInTheDocument()
    await user.clear(value)
    await user.type(value, '1000000000')
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByText('Enter a value of $999,999,999 or less')).toBeInTheDocument()
  })

  it('adding a deal sends what was entered, says "Deal added" and closes', async () => {
    const saves = stubSaves(() => jsonResponse(makeDeal(12, 'Warehouse handhelds')))
    const onSaved = vi.fn()
    const user = setup({ onSaved })
    await fillNewDeal(user)
    await user.click(screen.getByRole('button', { name: 'Add deal' }))

    expect(await screen.findByText('Deal added')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'POST',
        path: '/deals',
        body: {
          name: 'Warehouse handhelds',
          main_contact_id: 1,
          organization_id: 1,
          stage: 'new',
          value: 24500,
          probability: 10,
          close_date: addDays(todayString(), 30),
        },
      },
    ])
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 12, name: 'Warehouse handhelds' }))
  })

  it("can't be sent twice while it saves", async () => {
    stubSaves(() => new Promise<Response>(() => {}))
    const user = setup()
    await fillNewDeal(user)
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Add deal' })).toBeDisabled())
  })

  it("the server's message for the close date is read out with the field", async () => {
    stubSaves(() => jsonResponse({ errors: { close_date: 'Choose a close date' } }, 422))
    const user = setup()
    await fillNewDeal(user)
    await user.click(screen.getByRole('button', { name: 'Add deal' }))
    expect(await screen.findByText('Choose a close date')).toBeInTheDocument()
    expect(closeDate()).toHaveAccessibleDescription('Choose a close date')
  })

  it('editing starts with the deal, and Save changes sends the changes', async () => {
    const saves = stubSaves(() => jsonResponse(RENEWAL))
    const user = setup({ deal: RENEWAL })
    expect(screen.getByRole('heading', { name: 'Edit deal' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByLabelText('Name')).toHaveValue('Brightline renewal')
    expect(screen.getByRole('combobox', { name: 'Main contact' })).toHaveTextContent('Sarah Chen')
    expect(stage('Qualified')).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByLabelText('Value')).toHaveValue('64000')
    expect(probability()).toHaveValue('30')
    expect(closeDate()).toHaveTextContent('29 Jan 2027')

    await user.clear(probability())
    await user.type(probability(), '40')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Deal updated')).toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'PATCH',
        path: '/deals/7',
        body: {
          name: 'Brightline renewal',
          main_contact_id: 1,
          organization_id: 1,
          stage: 'qualified',
          value: 64000,
          probability: 40,
          close_date: '2027-01-29',
        },
      },
    ])
  })

  it('a deal added from a board column starts at that stage', () => {
    setup({ defaults: { stage: 'proposal' } })
    expect(stage('Proposal')).toHaveAttribute('aria-checked', 'true')
    expect(probability()).toHaveValue('50')
  })
})
