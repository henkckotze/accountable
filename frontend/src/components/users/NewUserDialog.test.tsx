import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast, Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithApp, stubApi } from '@/test/render'
import { NewUserDialog } from './NewUserDialog'

/** The dialog, open, with a server that answers the save with `answer`. */
function setup(answer = () => jsonResponse({ id: 'pending-1' }, 201)) {
  const requests = stubApi((request) => (request.method === 'POST' ? answer() : jsonResponse([])))
  const onOpenChange = vi.fn()
  renderWithApp(
    <>
      <NewUserDialog open onOpenChange={onOpenChange} />
      <Toaster />
    </>,
  )
  const dialog = screen.getByRole('dialog', { name: 'New user' })
  const saves = () => requests.filter((request) => request.method === 'POST')
  return { user: userEvent.setup(), dialog, saves, onOpenChange }
}

const role = (dialog: HTMLElement, name: string) =>
  within(within(dialog).getByRole('radiogroup', { name: 'Role' })).getByRole('radio', { name })

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

describe('NewUserDialog (RBAC.md, Adding a user)', () => {
  it('starts in Email, with Read only chosen, and says to make their account in Supabase too', () => {
    const { dialog } = setup()
    expect(within(dialog).getByLabelText('Email')).toHaveFocus()
    expect(role(dialog, 'Read only')).toBeChecked()
    expect(role(dialog, 'Admin')).not.toBeChecked()
    expect(dialog).toHaveTextContent(
      "Make their account in Supabase's dashboard too, with the same email address. They'll get this role the first time they sign in.",
    )
    expect(within(dialog).getByRole('button', { name: 'Add user' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('a missing or invalid email address says so, and nothing is sent', async () => {
    const { user, dialog, saves } = setup()
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter an email address')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Email'), 'jo@example')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('Enter a valid email address')).toBeInTheDocument()
    expect(saves()).toEqual([])
  })

  it('adds the person with the role chosen, says "User added" and closes', async () => {
    const { user, dialog, saves, onOpenChange } = setup()
    await user.type(within(dialog).getByLabelText('Email'), ' jo@example.com ')
    await user.click(role(dialog, 'Read and write'))
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await screen.findByText('User added')).toBeInTheDocument()
    expect(saves()).toEqual([{ method: 'POST', path: '/users', body: { email: 'jo@example.com', role: 'read_write' } }])
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("an address that's already a user gets the server's message under Email, and the dialog stays open", async () => {
    const { user, dialog, onOpenChange } = setup(() =>
      jsonResponse({ errors: { email: 'This person is already a user' } }, 422),
    )
    await user.type(within(dialog).getByLabelText('Email'), 'sam@accountable.example')
    await user.click(within(dialog).getByRole('button', { name: 'Add user' }))
    expect(await within(dialog).findByText('This person is already a user')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
