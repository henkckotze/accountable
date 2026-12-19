import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accessToken } from '@/lib/auth'
import { MODE_KEY, pageMode, reloadTheme } from '@/lib/mode'
import type { Me, Person, Role } from '@/lib/types'
import { setDeviceDark } from '@/test/device'
import { JORDAN, jsonResponse, MAYA, renderWithApp, stubApi, testClient } from '@/test/render'
import { UserMenu } from './UserMenu'

const root = document.documentElement

function setup(person: Person = MAYA, role: Role = 'admin') {
  let current: Me = { ...person, role }
  const requests = stubApi(({ method, path, body }) => {
    if (path.includes('/logout')) return new Response(null, { status: 204 })
    if (method === 'PATCH' && path === '/me') current = { ...current, name: (body as { name: string }).name }
    return jsonResponse(current)
  })
  const user = userEvent.setup()
  renderWithApp(
    <>
      <UserMenu />
      <Toaster />
    </>,
    testClient({ role: null }),
  )
  return { user, requests, button: screen.getByRole('button', { name: 'Your menu' }) }
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Your menu' }))
  return screen.findByRole('menu', { name: 'Your menu' })
}

beforeEach(() => {
  localStorage.removeItem(MODE_KEY)
  reloadTheme()
  root.className = ''
})

afterEach(() => vi.unstubAllGlobals())

describe('UserMenu (common.md, Your menu)', () => {
  it('is a round button with your initials, labelled "Your menu", with that tooltip', async () => {
    const { user, button } = setup()
    await waitFor(() => expect(button).toHaveTextContent('MO'))
    await user.hover(button)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Your menu')
  })

  it('until a name is set, shows the first letter of your email address', async () => {
    const { button } = setup(JORDAN)
    await waitFor(() => expect(button).toHaveTextContent('J'))
  })

  it('holds, from the top, your name, email and role, your name, the theme and Sign out', async () => {
    const { user } = setup()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Your menu' })).toHaveTextContent('MO'))
    const menu = await openMenu(user)
    expect(within(menu).getByText('Maya Ortiz')).toHaveClass('font-semibold')
    expect(within(menu).getByText(MAYA.email)).toHaveClass('text-muted-ink')
    const role = within(menu).getByText('Admin')
    expect(role).toHaveClass('text-muted-ink')
    expect(
      within(menu).getByText(MAYA.email).compareDocumentPosition(role) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    const items = [...menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')]
    expect(items.map((item) => item.textContent)).toEqual(['Change your name', 'Light', 'Dark', 'System', 'Sign out'])
    expect(within(menu).getByRole('group', { name: 'Theme' })).toBeInTheDocument()
  })

  it.each<[Role, string]>([
    ['read_write', 'Read and write'],
    ['read_only', 'Read only'],
  ])('names a %s role as "%s", with no badge', async (role, name) => {
    const { user, button } = setup(MAYA, role)
    await waitFor(() => expect(button).toHaveTextContent('MO'))
    const menu = await openMenu(user)
    expect(within(menu).getByText(name)).toHaveClass('text-muted-ink')
  })

  it('until a name is set, shows only your email address and offers "Set your name"', async () => {
    const { user, button } = setup(JORDAN)
    await waitFor(() => expect(button).toHaveTextContent('J'))
    const menu = await openMenu(user)
    expect(within(menu).getByText(JORDAN.email)).toBeInTheDocument()
    expect(within(menu).getByRole('menuitem', { name: 'Set your name' })).toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: 'Change your name' })).not.toBeInTheDocument()
  })

  it('setting your name saves it, says "Name saved", and changes your initials', async () => {
    const { user, button, requests } = setup(JORDAN)
    await waitFor(() => expect(button).toHaveTextContent('J'))
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Set your name' }))
    const dialog = await screen.findByRole('dialog', { name: 'Your name' })
    await user.type(within(dialog).getByLabelText('Name'), 'Jordan Reyes')
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Name saved')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(requests).toContainEqual({ method: 'PATCH', path: '/me', body: { name: 'Jordan Reyes' } })
    await waitFor(() => expect(button).toHaveTextContent('JR'))
  })

  it('the theme has a tick beside the current choice, Light when nothing is stored', async () => {
    const { user } = setup()
    const menu = await openMenu(user)
    expect(within(menu).getByRole('menuitemradio', { name: 'Light' })).toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'Dark' })).not.toBeChecked()
    expect(within(menu).getByRole('menuitemradio', { name: 'System' })).not.toBeChecked()
  })

  it('choosing Dark switches the page at once and keeps the choice, and the tick moves', async () => {
    const { user } = setup()
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: 'Dark' }))
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    expect(within(await openMenu(user)).getByRole('menuitemradio', { name: 'Dark' })).toBeChecked()
  })

  it('choosing System follows the device', async () => {
    setDeviceDark(true)
    const { user } = setup()
    await user.click(within(await openMenu(user)).getByRole('menuitemradio', { name: 'System' }))
    expect(pageMode()).toBe('dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('system')
  })

  it('Sign out ends the session in this browser only, and leaves the theme alone', async () => {
    localStorage.setItem(MODE_KEY, 'dark')
    reloadTheme()
    const { user, requests } = setup()
    expect(await accessToken()).not.toBeNull()
    await user.click(within(await openMenu(user)).getByRole('menuitem', { name: 'Sign out' }))
    await waitFor(async () => expect(await accessToken()).toBeNull())
    expect(requests.filter(({ path }) => path.includes('/logout')).map(({ path }) => path)).toEqual([
      'http://localhost:3000/stand-in-auth/auth/v1/logout?scope=local',
    ])
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
  })
})
