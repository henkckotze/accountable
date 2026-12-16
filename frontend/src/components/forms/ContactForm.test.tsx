import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeOrganization, renderWithApp, testClient } from '@/test/render'
import { ContactForm } from './ContactForm'

function setup(props: Partial<Parameters<typeof ContactForm>[0]> = {}) {
  const user = userEvent.setup()
  renderWithApp(<ContactForm open onOpenChange={() => {}} {...props} />, testClient({ organizations: [makeOrganization(1, 'Quillsoft')] }))
  return user
}

const status = (name: string) => within(screen.getByRole('radiogroup', { name: 'Status' })).getByRole('radio', { name })

describe('ContactForm', () => {
  it('the status starts as Lead', () => {
    setup()
    expect(status('Lead')).toHaveAttribute('aria-checked', 'true')
  })

  it('the status starts as the filtered status', () => {
    setup({ defaults: { status: 'qualified' } })
    expect(status('Qualified')).toHaveAttribute('aria-checked', 'true')
  })

  it('Add contact on an organization fills it in', () => {
    setup({ defaults: { organizationId: 1 } })
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Quillsoft')
  })

  it('a bad email shows "Enter a valid email address"', async () => {
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Sarah Chen')
    await user.type(screen.getByLabelText('Email'), 'sarah@brightline')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
  })

  it('a missing name shows "Enter a name"', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('Enter a name')).toBeInTheDocument()
  })
})
