import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { addDays, todayString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import type { Deal } from '@/lib/types'
import { makeContact, makeOrganization, renderWithApp, testClient } from '@/test/render'
import { DealForm } from './DealForm'

const BRIGHTLINE = makeOrganization(1, 'Brightline Logistics')
const QUILLSOFT = makeOrganization(2, 'Quillsoft')
const SARAH = makeContact(1, 'Sarah Chen', { id: 1, name: 'Brightline Logistics' })
const SAM = makeContact(2, 'Sam Whitaker', null)

function setup(props: Partial<Parameters<typeof DealForm>[0]> = {}) {
  const user = userEvent.setup()
  const client = testClient({ contacts: [SARAH, SAM], organizations: [BRIGHTLINE, QUILLSOFT] })
  renderWithApp(<DealForm open onOpenChange={() => {}} {...props} />, client)
  return user
}

const probability = () => screen.getByLabelText('Probability') as HTMLInputElement
const closeDate = () => screen.getByLabelText('Close date')
const stage = (name: string) => within(screen.getByRole('radiogroup', { name: 'Stage' })).getByRole('radio', { name })

async function pick(user: ReturnType<typeof userEvent.setup>, field: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }))
  await user.click(screen.getByRole('option', { name: new RegExp(option) }))
}

describe('DealForm', () => {
  it('a new deal starts at New, 10%, closing 30 days ahead', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'New deal' })).toBeInTheDocument()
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

  it("picking a main contact fills an empty organization with theirs", async () => {
    const user = setup()
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('No organization')
    await pick(user, 'Main contact', 'Sarah Chen')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Brightline Logistics')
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

  it('editing starts with the deal and says Save changes', () => {
    const deal: Deal = {
      id: 7,
      name: 'Brightline renewal',
      organization_id: 1,
      organization: { id: 1, name: 'Brightline Logistics' },
      main_contact_id: 1,
      main_contact: { id: 1, name: 'Sarah Chen' },
      stage: 'qualified',
      value: 64000,
      probability: 30,
      close_date: '2027-01-29',
      position: 0,
      created_at: '2026-10-01T09:00:00Z',
      updated_at: '2026-10-01T09:00:00Z',
    }
    setup({ deal })
    expect(screen.getByRole('heading', { name: 'Edit deal' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Brightline renewal')
    expect(probability()).toHaveValue('30')
    expect(closeDate()).toHaveTextContent('29 Jan 2027')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
  })

  it('a deal added from a board column starts at that stage', () => {
    setup({ defaults: { stage: 'proposal' } })
    expect(stage('Proposal')).toHaveAttribute('aria-checked', 'true')
    expect(probability()).toHaveValue('50')
  })
})
