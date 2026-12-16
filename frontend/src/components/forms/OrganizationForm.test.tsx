import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OrganizationListItem } from '@/lib/types'
import { jsonResponse, makeOrganization, renderWithApp, stubApi, testClient } from '@/test/render'
import { industriesInUse, OrganizationForm } from './OrganizationForm'

const withIndustry = (id: number, industry: string | null) => ({ ...makeOrganization(id, `Org ${id}`), industry })

const BRIGHTLINE: OrganizationListItem = {
  ...makeOrganization(3, 'Brightline Logistics'),
  website: 'https://brightlinelogistics.example',
  notes: 'Renews every January.',
}

describe('industriesInUse', () => {
  it('lists each industry once, A to Z, leaving out blanks', () => {
    const orgs = [
      withIndustry(1, 'Retail'),
      withIndustry(2, 'Logistics'),
      withIndustry(3, null),
      withIndustry(4, '  '),
      withIndustry(5, 'Retail'),
    ]
    expect(industriesInUse(orgs)).toEqual(['Logistics', 'Retail'])
  })

  it('counts spellings that differ only in case as one, keeping the most used', () => {
    const orgs = [
      withIndustry(1, 'Healthcare'),
      withIndustry(2, 'healthcare'),
      withIndustry(3, 'Healthcare'),
      withIndustry(4, ' Education '),
    ]
    expect(industriesInUse(orgs)).toEqual(['Education', 'Healthcare'])
  })
})

type Props = Partial<Parameters<typeof OrganizationForm>[0]>

/** The form as a page opens it: closing it (Cancel, Esc or a save) takes it away. */
function OpenedOrganizationForm(props: Props) {
  const [open, setOpen] = useState(true)
  return <OrganizationForm {...props} open={open} onOpenChange={setOpen} />
}

function setup(props: Props = {}, organizations = [BRIGHTLINE]) {
  const user = userEvent.setup()
  renderWithApp(
    <>
      <OpenedOrganizationForm {...props} />
      <Toaster />
    </>,
    testClient({ organizations }),
  )
  return user
}

/** Saves answer with `saved`; the list reloaded after a save answers as before. */
function stubSaves(saved: Response) {
  const requests = stubApi(({ method }) => (method === 'GET' ? jsonResponse([BRIGHTLINE]) : saved))
  return () => requests.filter((request) => request.method !== 'GET')
}

const dialog = () => screen.queryByRole('dialog')

describe('OrganizationForm', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('the cursor starts in Name', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'New organization' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
  })

  it('the Industry field suggests the industries already in use (spec 2)', () => {
    setup({}, [withIndustry(1, 'Manufacturing'), withIndustry(2, 'Logistics'), withIndustry(3, 'Logistics')])
    const field = screen.getByLabelText('Industry') as HTMLInputElement
    expect(field.list).not.toBeNull()
    expect([...field.list!.options].map((option) => option.value)).toEqual(['Logistics', 'Manufacturing'])
  })

  it('adding an organization sends what was entered, says "Organization added" and closes', async () => {
    const saves = stubSaves(jsonResponse({ ...BRIGHTLINE, id: 9, name: 'Zephyr Analytics' }))
    const onSaved = vi.fn()
    const user = setup({ onSaved })
    await user.type(screen.getByLabelText('Name'), 'Zephyr Analytics')
    await user.type(screen.getByLabelText('Website'), 'zephyr-analytics.example')
    await user.type(screen.getByLabelText('Industry'), 'Software')
    await user.click(screen.getByRole('button', { name: 'Add organization' }))

    expect(await screen.findByText('Organization added')).toBeInTheDocument()
    expect(dialog()).not.toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'POST',
        path: '/organizations',
        body: { name: 'Zephyr Analytics', website: 'zephyr-analytics.example', industry: 'Software', notes: null },
      },
    ])
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 9, name: 'Zephyr Analytics' }))
  })

  it('editing starts with the organization, and Save changes sends the changes', async () => {
    const saves = stubSaves(jsonResponse(BRIGHTLINE))
    const user = setup({ organization: BRIGHTLINE })
    expect(screen.getByRole('heading', { name: 'Edit organization' })).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveFocus()
    expect(screen.getByLabelText('Name')).toHaveValue('Brightline Logistics')
    expect(screen.getByLabelText('Website')).toHaveValue('https://brightlinelogistics.example')
    expect(screen.getByLabelText('Industry')).toHaveValue('Logistics')
    expect(screen.getByLabelText('Notes')).toHaveValue('Renews every January.')

    await user.type(screen.getByLabelText('Notes'), ' Ask for a reference.')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('Organization updated')).toBeInTheDocument()
    expect(saves()).toEqual([
      {
        method: 'PATCH',
        path: '/organizations/3',
        body: {
          name: 'Brightline Logistics',
          website: 'https://brightlinelogistics.example',
          industry: 'Logistics',
          notes: 'Renews every January. Ask for a reference.',
        },
      },
    ])
  })

  it('an organization with no website, industry or notes shows those fields empty', () => {
    setup({ organization: withIndustry(4, null) })
    expect(screen.getByLabelText('Website')).toHaveValue('')
    expect(screen.getByLabelText('Industry')).toHaveValue('')
    expect(screen.getByLabelText('Notes')).toHaveValue('')
  })

  it('a missing name shows "Enter a name", and nothing is sent', async () => {
    const saves = stubSaves(jsonResponse(BRIGHTLINE))
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Add organization' }))
    expect(await screen.findByText('Enter a name')).toBeInTheDocument()
    expect(screen.getByLabelText('Name')).toHaveAccessibleDescription('Enter a name')
    expect(saves()).toEqual([])
  })

  it('a save that fails says so and keeps the form open', async () => {
    stubSaves(jsonResponse({}, 500))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Zephyr Analytics')
    await user.click(screen.getByRole('button', { name: 'Add organization' }))
    expect(await screen.findByText("Couldn't save the organization. Try again.")).toBeInTheDocument()
    expect(dialog()).toBeInTheDocument()
  })

  it('Esc closes the form without saving', async () => {
    const saves = stubSaves(jsonResponse(BRIGHTLINE))
    const user = setup()
    await user.type(screen.getByLabelText('Name'), 'Zephyr Analytics')
    await user.keyboard('{Escape}')
    expect(dialog()).not.toBeInTheDocument()
    expect(saves()).toEqual([])
  })
})
