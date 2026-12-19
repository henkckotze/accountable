import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast, Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { User } from '@/lib/types'
import { USERS_KEY } from '@/lib/users'
import { jsonResponse, renderWithApp, stubApi, testClient, type ApiRequest } from '@/test/render'
import { SIGNED_IN_AS } from '@/test/session'
import { UsersPage } from './UsersPage'

// Maya, an admin, is signed in (test/session.ts).
const MAYA: User = { ...SIGNED_IN_AS.admin, signed_in: true, added_at: '2026-01-05T09:00:00Z' }
const SAM: User = { ...SIGNED_IN_AS.read_write, signed_in: true, added_at: '2026-02-10T09:00:00Z' }
const JORDAN: User = {
  id: '00000000-0000-4000-a000-000000000004',
  email: 'jordan@accountable.example',
  name: null,
  role: 'read_only',
  signed_in: true,
  added_at: '2026-03-01T09:00:00Z',
}
const JO: User = {
  id: 'pending-3',
  email: 'jo@example.com',
  name: null,
  role: 'read_write',
  signed_in: false,
  added_at: '2026-12-14T11:00:00Z',
}
// In the server's order: by name, or by email address for people with no name.
const USERS = [JO, JORDAN, MAYA, SAM]

type Answer = (request: ApiRequest) => Response

/** The page with `users` loaded. The server answers a change with `answer`, and a reload with the same list. */
function setup({ users = USERS, answer = () => jsonResponse({}) }: { users?: User[]; answer?: Answer } = {}) {
  const requests = stubApi((request) => {
    if (request.method !== 'GET') return answer(request)
    return jsonResponse(request.path === '/me' ? SIGNED_IN_AS.admin : users)
  })
  const client = testClient()
  client.setQueryData(USERS_KEY, users)
  renderWithApp(
    <>
      <UsersPage />
      <Toaster />
    </>,
    client,
  )
  const changes = () => requests.filter((request) => request.method !== 'GET')
  const reloads = () => requests.filter((request) => request.method === 'GET').map((request) => request.path)
  return { user: userEvent.setup(), changes, reloads }
}

const rows = () => screen.getAllByRole('row').slice(1)
const row = (name: string) => rows().find((r) => within(r).getAllByRole('cell')[0].textContent?.startsWith(name))!
const cells = (name: string) =>
  within(row(name))
    .getAllByRole('cell')
    .map((cell) => cell.textContent)

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
})

describe('UsersPage (RBAC.md, The Users page)', () => {
  it('has "Users", the number of users, the note under the header and New user', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Users4')
    expect(
      screen.getByText(
        "Accounts are made in Supabase's dashboard. A person's role here decides what they can do in Accountable.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New user' })).toBeInTheDocument()
  })

  it('lists everyone in the order the server sends, marking you and whoever has not signed in yet', () => {
    setup()
    expect(rows().map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual([
      'jo@example.com Not signed in yet',
      'jordan@accountable.example',
      'Maya Ortiz You',
      'Sam Patel',
    ])
  })

  it('each row has the email address, the role badge and the date added', () => {
    setup()
    expect(cells('Sam Patel').slice(1, 4)).toEqual(['sam@accountable.example', 'Read and write', '10 Feb 2026'])
    expect(cells('jo@example.com').slice(1, 4)).toEqual(['jo@example.com', 'Read and write', '14 Dec 2026'])
    expect(cells('Maya Ortiz')[2]).toBe('Admin')
    expect(cells('jordan@accountable.example')[2]).toBe('Read only')
  })

  describe('Change role', () => {
    it('ticks the current role; choosing another saves it and says so', async () => {
      const { user, changes } = setup({ answer: () => jsonResponse({ ...SAM, role: 'read_only' }) })
      await user.click(screen.getByRole('button', { name: 'Change role for Sam Patel' }))
      const menu = screen.getByRole('menu', { name: 'Change role for Sam Patel' })
      expect(within(menu).getByRole('menuitemradio', { name: 'Read and write' })).toBeChecked()
      expect(within(menu).getByRole('menuitemradio', { name: 'Admin' })).not.toBeChecked()
      await user.click(within(menu).getByRole('menuitemradio', { name: 'Read only' }))
      expect(await screen.findByText('Sam Patel is now Read only.')).toBeInTheDocument()
      expect(changes()).toEqual([{ method: 'PATCH', path: `/users/${SAM.id}`, body: { role: 'read_only' } }])
    })

    it('choosing the current role again sends nothing', async () => {
      const { user, changes } = setup()
      await user.click(screen.getByRole('button', { name: 'Change role for Sam Patel' }))
      await user.click(screen.getByRole('menuitemradio', { name: 'Read and write' }))
      expect(changes()).toEqual([])
    })

    it('on your own row, while you are the only admin, the other roles are off and the menu says why', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Change role for Maya Ortiz' }))
      const menu = screen.getByRole('menu', { name: 'Change role for Maya Ortiz' })
      expect(within(menu).getByRole('menuitemradio', { name: 'Read and write' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
      expect(within(menu).getByRole('menuitemradio', { name: 'Read only' })).toHaveAttribute('aria-disabled', 'true')
      expect(within(menu).getByText("You're the only admin, so you can't change your own role.")).toBeInTheDocument()
    })

    it('someone added as an admin who has not signed in yet does not count: you are still the only admin', async () => {
      const { user } = setup({ users: [{ ...JO, role: 'admin' }, MAYA, SAM] })
      await user.click(screen.getByRole('button', { name: 'Change role for Maya Ortiz' }))
      expect(screen.getByRole('menuitemradio', { name: 'Read only' })).toHaveAttribute('aria-disabled', 'true')
    })

    it('once someone else is an admin, you can change your own role', async () => {
      const { user } = setup({ users: [MAYA, { ...SAM, role: 'admin' }] })
      await user.click(screen.getByRole('button', { name: 'Change role for Maya Ortiz' }))
      const menu = screen.getByRole('menu', { name: 'Change role for Maya Ortiz' })
      expect(within(menu).getByRole('menuitemradio', { name: 'Read only' })).not.toHaveAttribute('aria-disabled')
      expect(within(menu).queryByText(/only admin/)).not.toBeInTheDocument()
    })

    it("the server's refusal is shown as it says it", async () => {
      const message = "You're the only admin, so you can't change your own role."
      const { user } = setup({
        users: [MAYA, { ...SAM, role: 'admin' }],
        answer: () => jsonResponse({ detail: message }, 409),
      })
      await user.click(screen.getByRole('button', { name: 'Change role for Maya Ortiz' }))
      await user.click(screen.getByRole('menuitemradio', { name: 'Read only' }))
      expect(await screen.findByText(message)).toBeInTheDocument()
    })
  })

  describe('Delete', () => {
    it("can't be pressed on your own row, and its tooltip says why", async () => {
      const { user } = setup()
      const own = screen.getByRole('button', { name: 'Delete Maya Ortiz' })
      expect(own).toHaveAttribute('aria-disabled', 'true')
      await user.hover(own)
      expect(await screen.findByRole('tooltip', { name: "You can't delete yourself." })).toBeInTheDocument()
      await user.click(own)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('asks first about someone who has signed in, then deletes them and says so', async () => {
      const { user, changes } = setup({ answer: () => new Response(null, { status: 204 }) })
      await user.click(screen.getByRole('button', { name: 'Delete Sam Patel' }))
      const dialog = screen.getByRole('alertdialog')
      expect(dialog).toHaveTextContent(
        "Delete Sam Patel?They won't be able to use Accountable any more. Their name stays on the records they added. Remove their account in Supabase's dashboard too.Cancel",
      )
      await user.click(within(dialog).getByRole('button', { name: 'Delete user' }))
      expect(await screen.findByText('User deleted')).toBeInTheDocument()
      expect(changes()).toEqual([{ method: 'DELETE', path: `/users/${SAM.id}`, body: undefined }])
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('says something else about someone who has not signed in yet', async () => {
      const { user } = setup()
      await user.click(screen.getByRole('button', { name: 'Delete jo@example.com' }))
      expect(screen.getByRole('alertdialog')).toHaveTextContent(
        "Delete jo@example.com?They haven't signed in yet. If they have an account in Supabase, they'll start as Read only when they do.",
      )
    })
  })

  it.each([
    [
      'changing a role',
      'Change role for Sam Patel',
      () => screen.getByRole('menuitemradio', { name: 'Read only' }),
      'Sam Patel is now Read only.',
    ],
    ['deleting someone', 'Delete Sam Patel', () => screen.getByRole('button', { name: 'Delete user' }), 'User deleted'],
  ])(
    '%s reloads the list and who you are, as your own role may be the one that changed',
    async (_name, open, choice, said) => {
      const { user, reloads } = setup({ answer: () => new Response(null, { status: 204 }) })
      await user.click(screen.getByRole('button', { name: open }))
      await user.click(choice())
      expect(await screen.findByText(said)).toBeInTheDocument()
      await vi.waitFor(() => expect(reloads().sort()).toEqual(['/me', '/users']))
    },
  )

  it('New user opens the dialog', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'New user' }))
    expect(screen.getByRole('dialog', { name: 'New user' })).toBeInTheDocument()
  })
})
