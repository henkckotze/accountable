import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Contact } from '@/lib/types'
import { jsonResponse, makeContact, makeOrganization, renderWithApp, stubApi, testClient } from '@/test/render'
import { ContactForm } from './ContactForm'

const QUILLSOFT = makeOrganization(1, 'Quillsoft')
const SARAH: Contact = {
  ...makeContact(4, 'Sarah Chen', { id: 1, name: 'Quillsoft' }),
  email: 'sarah.chen@quillsoft.example',
  phone: '(404) 555-0114',
  job_title: 'Operations lead',
  status: 'qualified',
}

type Props = Partial<Parameters<typeof ContactForm>[0]>

/** The form as a page opens it: closing it (Cancel, Esc or a save) takes it away. */
function OpenedContactForm(props: Props) {
  const [open, setOpen] = useState(true)
  return <ContactForm {...props} open={open} onOpenChange={setOpen} />
}

function setup(props: Props = {}) {
  const user = userEvent.setup()
  renderWithApp(
    <>
      <OpenedContactForm {...props} />
      <Toaster />
    </>,
    testClient({ organizations: [QUILLSOFT] }),
  )
  return user
}

/** Saves answer with `saved`; the lists reloaded after a save answer as before. */
function stubSaves(saved: Response | (() => Response)) {
  const requests = stubApi(({ method }) => {
    if (method === 'GET') return jsonResponse([QUILLSOFT])
    return typeof saved === 'function' ? saved() : saved
  })
  return () => requests.filter((request) => request.method !== 'GET')
}

const dialog = () => screen.queryByRole('dialog')
const status = (name: string) => within(screen.getByRole('radiogroup', { name: 'Status' })).getByRole('radio', { name })

describe('ContactForm', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('the cursor starts in Name', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'New contact' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
  })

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
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter a valid email address')
  })

  it('a missing name shows "Enter a name"', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText('Enter a name')).toBeInTheDocument()
  })

  it('adding a contact sends what was entered, says "Contact added" and closes', async () => {
    const saves = stubSaves(jsonResponse({ ...SARAH, deals: [] }))
    const onSaved = vi.fn()
    const user = setup({ onSaved })
    await user.type(screen.getByLabelText('Name'), ' Sarah Chen ')
    await user.type(screen.getByLabelText('Email'), 'sarah.chen@quillsoft.example')
    await user.click(screen.getByRole('combobox', { name: 'Organization' }))
    await user.click(screen.getByRole('option', { name: /Quillsoft/ }))
    await user.click(status('Customer'))
    await user.click(screen.getByRole('button', { name: 'Add contact' }))

    expect(await screen.findByText('Contact added')).toBeInTheDocument()
    expect(dialog()).not.toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'POST',
        path: '/contacts',
        body: {
          name: 'Sarah Chen',
          email: 'sarah.chen@quillsoft.example',
          phone: null,
          job_title: null,
          organization_id: 1,
          status: 'customer',
        },
      },
    ])
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 4, name: 'Sarah Chen' }))
  })

  it('editing starts with the contact, and Save changes sends the changes', async () => {
    const saves = stubSaves(jsonResponse({ ...SARAH, job_title: 'Head of operations', deals: [] }))
    const user = setup({ contact: SARAH })
    expect(screen.getByRole('heading', { name: 'Edit contact' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByLabelText('Name')).toHaveValue('Sarah Chen')
    expect(screen.getByLabelText('Email')).toHaveValue('sarah.chen@quillsoft.example')
    expect(screen.getByLabelText('Phone')).toHaveValue('(404) 555-0114')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('Quillsoft')
    expect(status('Qualified')).toHaveAttribute('aria-checked', 'true')

    await user.clear(screen.getByLabelText('Job title'))
    await user.type(screen.getByLabelText('Job title'), 'Head of operations')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Contact updated')).toBeInTheDocument()
    expect(dialog()).not.toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'PATCH',
        path: '/contacts/4',
        body: {
          name: 'Sarah Chen',
          email: 'sarah.chen@quillsoft.example',
          phone: '(404) 555-0114',
          job_title: 'Head of operations',
          organization_id: 1,
          status: 'qualified',
        },
      },
    ])
  })

  it('a contact with no email, phone or job title shows those fields empty', () => {
    setup({ contact: makeContact(5, 'Sam Whitaker', null) })
    expect(screen.getByLabelText('Email')).toHaveValue('')
    expect(screen.getByLabelText('Phone')).toHaveValue('')
    expect(screen.getByLabelText('Job title')).toHaveValue('')
    expect(screen.getByRole('combobox', { name: 'Organization' })).toHaveTextContent('No organization')
  })

  it("puts the server's messages under their fields, with the cursor in the first", async () => {
    stubSaves(jsonResponse({ errors: { email: 'Enter a valid email address' } }, 422))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Sarah Chen')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))

    const email = screen.getByLabelText('Email')
    await vi.waitFor(() => expect(email).toHaveAccessibleDescription('Enter a valid email address'))
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveFocus()
    expect(dialog()).toBeInTheDocument()
  })

  it("shows the server's message for the whole form above the buttons", async () => {
    stubSaves(jsonResponse({ errors: { _: 'That organization no longer exists' } }, 422))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Sarah Chen')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await within(dialog()!).findByRole('alert')).toHaveTextContent('That organization no longer exists')
  })

  it('a save that fails says so and keeps the form open with what was typed', async () => {
    stubSaves(jsonResponse({}, 500))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Sarah Chen')
    await user.click(screen.getByRole('button', { name: 'Add contact' }))
    expect(await screen.findByText("Couldn't save the contact. Try again.")).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveValue('Sarah Chen')
  })

  it('Cancel closes the form without saving', async () => {
    const saves = stubSaves(jsonResponse({}))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Sarah Chen')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(dialog()).not.toBeInTheDocument()
    expect(saves()).toEqual([])
  })
})
