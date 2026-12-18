import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, MAYA, renderWithApp, stubApi } from '@/test/render'
import { NameDialog } from './NameDialog'

afterEach(() => vi.unstubAllGlobals())

function setup(name: string | null, answer = (body: unknown) => jsonResponse({ ...MAYA, ...(body as object) })) {
  const requests = stubApi(({ body }) => answer(body))
  const onOpenChange = vi.fn()
  const user = userEvent.setup()
  renderWithApp(
    <>
      <NameDialog open onOpenChange={onOpenChange} name={name} />
      <Toaster />
    </>,
  )
  const dialog = screen.getByRole('dialog', { name: 'Your name' })
  return { user, requests, onOpenChange, dialog, field: within(dialog).getByLabelText('Name') }
}

describe('NameDialog (common.md, Your menu)', () => {
  it('has one field, Name, with the cursor in it, and the buttons "Save name" and "Cancel"', () => {
    const { dialog, field } = setup(null)
    expect(field).toHaveFocus()
    expect(field).toHaveValue('')
    expect(
      within(dialog)
        .getAllByRole('button', { name: /Save name|Cancel/ })
        .map((b) => b.textContent),
    ).toEqual(['Cancel', 'Save name'])
  })

  it('starts with your name when it is set', () => {
    expect(setup('Maya Ortiz').field).toHaveValue('Maya Ortiz')
  })

  it('saves the name trimmed, says "Name saved" and closes', async () => {
    const { user, field, requests, onOpenChange } = setup('Maya Ortiz')
    await user.clear(field)
    await user.type(field, '  Maya O.  ')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('Name saved')).toBeInTheDocument()
    expect(requests).toEqual([{ method: 'PATCH', path: '/me', body: { name: 'Maya O.' } }])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('an empty name says "Enter your name", and nothing is sent', async () => {
    const { user, field, dialog, requests } = setup('Maya Ortiz')
    await user.clear(field)
    await user.type(field, '   ')
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    expect(await within(dialog).findByText('Enter your name')).toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it('a name over 200 characters says so', async () => {
    const { user, field, dialog, requests } = setup(null)
    await user.click(field)
    await user.paste('M'.repeat(201))
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    expect(await within(dialog).findByText('Use 200 characters or fewer')).toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it("puts the server's message under the field", async () => {
    const { user, field, dialog } = setup(null, () => jsonResponse({ errors: { name: 'Enter your name' } }, 422))
    await user.type(field, 'Jo')
    await user.keyboard('{Enter}')
    expect(await within(dialog).findByText('Enter your name')).toBeInTheDocument()
  })

  it('Cancel closes without saving', async () => {
    const { user, dialog, requests, onOpenChange } = setup('Maya Ortiz')
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(requests).toEqual([])
  })
})
