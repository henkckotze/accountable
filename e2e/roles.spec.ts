import type { Browser, Page } from '@playwright/test'
import { API, JORDAN, PRIYA, SAM, type Teammate } from './constants'
import { apiAs, apiGet, columnTexts, dragTo, expect, fillInSignIn, nextFrames, pinnedNow, signIn, test } from './fixtures'

// Roles and users (RBAC.md): what each role can do and see, the Users page, and a role changed or a
// person deleted while the app is open. The fixture signs in as Maya, an admin, unless a test says
// otherwise, and puts back the teammates' fixed roles and access before each test.

type Ref = { id: number; name: string }
type TimelinePage = { entries: { activity: { follow_up_date: string | null } | null }[] }

const ROLE_REFUSED = "Your role doesn't allow this. Ask an admin if you need it."
const NO_ACCESS = 'You no longer have access to Accountable. Ask the person who looks after Accountable for your team.'

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sections = (page: Page) => page.getByRole('navigation', { name: 'Sections' })
const usersLink = (page: Page) => sections(page).getByRole('link', { name: 'Users' })
const userRow = (page: Page, name: string) => page.getByRole('main').getByRole('row').filter({ hasText: name })
const column = (page: Page, stage: string) => page.getByRole('region', { name: stage, exact: true })
const card = (page: Page, stage: string, name: string) =>
  column(page, stage).getByRole('button', { name: new RegExp(`^${escape(name)}, \\$`) })
const editButton = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Edit', exact: true })

/** A second browser, with its own sign-in, for a teammate working at the same time. */
async function browserFor(browser: Browser, teammate: Teammate): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.clock.setSystemTime(pinnedNow())
  await signIn(page, teammate)
  return page
}

/** On the Users page: chooses a role in a person's Change role menu, and waits for the message. */
async function changeRole(page: Page, name: string, role: string) {
  await page.getByRole('button', { name: `Change role for ${name}` }).click()
  await page.getByRole('menuitemradio', { name: role }).click()
  await expect(page.getByText(`${name} is now ${role}.`)).toBeVisible()
}

test.describe('Maya, an admin', () => {
  test('sees Users in the top bar, and the Users page lists the teammates with their roles', async ({ page }) => {
    await page.goto('/')
    await expect(usersLink(page)).toBeVisible()
    await page.goto('/pipeline')
    await usersLink(page).click()
    await expect(page).toHaveURL(/\/admin\/users$/)
    await expect(usersLink(page)).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Users\s*4$/)
    expect(await columnTexts(page, 0)).toEqual(['jordan@accountable.example', 'Maya Ortiz You', 'Priya Nair', 'Sam Patel'])
    expect(await columnTexts(page, 2)).toEqual(['Read only', 'Admin', 'Read only', 'Read and write'])
  })

  test('with Users added, the top bar still fits at 1280 pixels wide', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')
    await expect(usersLink(page)).toBeVisible()
    const menu = page.getByRole('banner').getByRole('button', { name: 'Your menu' })
    const box = (await menu.boundingBox())!
    const width = await page.evaluate(() => document.documentElement.clientWidth)
    expect(box.x + box.width, 'your menu is inside the window').toBeLessThanOrEqual(width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'nothing scrolls sideways').toBe(width)
  })

  test("adds a person, changes a role and back, can't delete herself, and it's all kept after a reload", async ({ page }) => {
    await page.goto('/admin/users')
    await page.getByRole('button', { name: 'New user' }).click()
    const dialog = page.getByRole('dialog', { name: 'New user' })
    await dialog.getByLabel('Email').fill('new.person@accountable.example')
    await dialog.getByRole('radio', { name: 'Read and write' }).click()
    await dialog.getByRole('button', { name: 'Add user' }).click()
    await expect(page.getByText('User added')).toBeVisible()
    const added = userRow(page, 'new.person@accountable.example')
    await expect(added).toContainText('Not signed in yet')
    await expect(added).toContainText('Read and write')

    await changeRole(page, 'Sam Patel', 'Read only')
    await expect(userRow(page, 'Sam Patel')).toContainText('Read only')
    await page.reload()
    await expect(userRow(page, 'Sam Patel')).toContainText('Read only')
    await expect(added).toContainText('Not signed in yet')
    await changeRole(page, 'Sam Patel', 'Read and write')
    await page.reload()
    await expect(userRow(page, 'Sam Patel')).toContainText('Read and write')

    const own = page.getByRole('button', { name: 'Delete Maya Ortiz' })
    await expect(own).toBeDisabled()
    await own.click({ force: true })
    await expect(page.getByRole('alertdialog')).toHaveCount(0)

    // The test reset keeps pending entries, so the person added goes again, which a pending entry can.
    await page.getByRole('button', { name: 'Delete new.person@accountable.example' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete user' }).click()
    await expect(page.getByText('User deleted')).toBeVisible()
    await expect(added).toHaveCount(0)
  })
})

test.describe('Sam, Read and write', () => {
  test.use({ signedInAs: SAM })

  test('edits an organization and moves a deal, but has no Users link, and /admin/users opens the dashboard', async ({ page, request }) => {
    const [organization] = await apiGet<Ref[]>(request, '/organizations')
    await page.goto(`/organizations/${organization.id}`)
    await editButton(page).click()
    const edit = page.getByRole('dialog', { name: 'Edit organization' })
    await edit.getByLabel('Industry').fill('Field services')
    await edit.getByRole('button', { name: 'Save changes' }).click()
    await expect(edit).toBeHidden()
    await expect(page.getByRole('main')).toContainText('Field services')

    await page.goto('/pipeline')
    const saved = page.waitForResponse('**/api/deals/*/move')
    await dragTo(page, card(page, 'New', 'Dock scanner refresh'), card(page, 'Proposal', 'Site office network'))
    expect((await saved).ok()).toBe(true)
    await expect(card(page, 'Proposal', 'Dock scanner refresh')).toBeVisible()

    await expect(usersLink(page)).toHaveCount(0)
    await page.goto('/admin/users')
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    expect(new URL(page.url()).pathname).toBe('/')
  })
})

test.describe('Priya, Read only', () => {
  test.use({ signedInAs: PRIYA })

  test('every page opens with its data, with no control that changes anything', async ({ page, request }) => {
    const [organization] = await apiGet<Ref[]>(request, '/organizations')
    const [deal] = await apiGet<Ref[]>(request, '/deals')
    // A contact with a follow-up on its timeline, so the page shows a follow-up chip.
    let contact: Ref | undefined
    for (const candidate of await apiGet<Ref[]>(request, '/contacts')) {
      const { entries } = await apiGet<TimelinePage>(request, `/contacts/${candidate.id}/timeline`)
      if (entries.some((entry) => entry.activity?.follow_up_date)) {
        contact = candidate
        break
      }
    }
    expect(contact, 'a contact with a follow-up').toBeDefined()

    const timeline = page.getByRole('list', { name: 'Timeline entries' })
    const pages: [string, ReturnType<Page['locator']>][] = [
      ['/', page.locator('[data-follow-up]').first()],
      ['/organizations', page.getByRole('main').getByRole('row').nth(1)],
      [`/organizations/${organization.id}`, timeline],
      ['/contacts', page.getByRole('main').getByRole('row').nth(1)],
      [`/contacts/${contact!.id}`, page.getByText(/^Follow up |^Done$/).first()],
      ['/deals', page.getByRole('main').getByRole('row').nth(1)],
      [`/deals/${deal.id}`, timeline],
      ['/pipeline', page.locator('[data-deal-id]').first()],
    ]
    const changers = page.getByRole('main').getByRole('button', { name: /^(New|Edit|Delete|Add|Log activity)\b/ })
    for (const [address, loaded] of pages) {
      await page.goto(address)
      await expect(loaded, `${address} shows its data`).toBeVisible()
      await expect(changers, `${address} has no button that changes a record`).toHaveCount(0)
      await expect(page.getByRole('main').getByRole('checkbox'), `${address} has no follow-up checkbox`).toHaveCount(0)
      await expect(page.getByRole('main').getByRole('form', { name: 'Log activity' })).toHaveCount(0)
    }
    await expect(usersLink(page)).toHaveCount(0)
  })

  test('a card dragged on the board stays where it was, and a click still opens the deal', async ({ page }) => {
    const moves: string[] = []
    page.on('request', (request) => {
      if (request.url().endsWith('/move')) moves.push(request.url())
    })
    await page.goto('/pipeline')
    const scanners = card(page, 'New', 'Dock scanner refresh')
    await expect(scanners).toBeVisible()

    await dragTo(page, scanners, card(page, 'Proposal', 'Site office network'))
    await nextFrames(page)
    await expect(scanners).toBeVisible()
    await expect(card(page, 'Proposal', 'Dock scanner refresh')).toHaveCount(0)

    await scanners.focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Space')
    await nextFrames(page)
    await expect(scanners).toBeVisible()
    expect(moves).toEqual([])
    await expect(page).toHaveURL(/\/pipeline$/)

    await scanners.click()
    await expect(page).toHaveURL(/\/deals\/\d+$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Dock scanner refresh' })).toBeVisible()
  })

  test('can still set her name', async ({ page }) => {
    await page.goto('/')
    const menuButton = page.getByRole('banner').getByRole('button', { name: 'Your menu' })
    await menuButton.click()
    await expect(page.getByRole('menu', { name: 'Your menu' })).toContainText('Read only')
    await page.getByRole('menuitem', { name: 'Change your name' }).click()
    const dialog = page.getByRole('dialog', { name: 'Your name' })
    await dialog.getByLabel('Name').fill('Priya Natarajan Nair')
    await dialog.getByRole('button', { name: 'Save name' }).click()
    await expect(page.getByText('Name saved')).toBeVisible()
    await expect(dialog).toBeHidden()
    await page.reload()
    await menuButton.click()
    await expect(page.getByRole('menu', { name: 'Your menu' })).toContainText('Priya Natarajan Nair')
  })

  test('a write sent straight to the API with her token is refused with 403, and changes nothing', async ({ playwright, request }) => {
    const priya = await apiAs(playwright, PRIYA)
    try {
      const response = await priya.post(`${API}/organizations`, { data: { name: 'Sent straight to the API' } })
      expect(response.status()).toBe(403)
      expect(await response.json()).toEqual({ reason: 'role' })
    } finally {
      await priya.dispose()
    }
    const names = (await apiGet<Ref[]>(request, '/organizations')).map((organization) => organization.name)
    expect(names).not.toContain('Sent straight to the API')
  })
})

test('a role changed while the app is open applies at the next save, and the controls it no longer allows go', async ({ page, browser, request }) => {
  const [deal] = await apiGet<Ref[]>(request, '/deals')
  const sam = await browserFor(browser, SAM)
  await sam.goto(`/deals/${deal.id}`)
  await expect(editButton(sam)).toBeVisible()

  await page.goto('/admin/users')
  await changeRole(page, 'Sam Patel', 'Read only')

  // Sam's screen still shows Edit until he tries something.
  await editButton(sam).click()
  const edit = sam.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByLabel('Name').fill(`${deal.name} (renewed)`)
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await expect(sam.getByText(ROLE_REFUSED)).toBeVisible()
  await expect(sam.getByText(/Couldn't save/)).toHaveCount(0)
  await expect(edit).toBeHidden()
  await expect(editButton(sam)).toHaveCount(0)
  await expect(sam.getByRole('heading', { level: 1 })).toHaveText(deal.name)
  await sam.context().close()
})

test('a deleted person sees the sign-in screen with its message at their next request, and again after signing in', async ({ page, browser }) => {
  const jordan = await browserFor(browser, JORDAN)
  await jordan.goto('/organizations')
  await expect(jordan.getByRole('main').getByRole('row').nth(1)).toBeVisible()

  await page.goto('/admin/users')
  await page.getByRole('button', { name: `Delete ${JORDAN.email}` }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(`Delete ${JORDAN.email}?`)
  await expect(dialog).toContainText("They won't be able to use Accountable any more.")
  await dialog.getByRole('button', { name: 'Delete user' }).click()
  await expect(page.getByText('User deleted')).toBeVisible()
  await expect(userRow(page, JORDAN.email)).toHaveCount(0)

  // Jordan's app is still open: the next request ends the session.
  await sections(jordan).getByRole('link', { name: 'Contacts' }).click()
  await expect(jordan.getByText(NO_ACCESS)).toBeVisible()
  await expect(jordan.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()

  // Their Supabase account still works, so they can sign in there, and Accountable says the same.
  await fillInSignIn(jordan, JORDAN.email)
  await expect(jordan.getByText(NO_ACCESS)).toBeVisible()
  await expect(sections(jordan)).toHaveCount(0)
  await jordan.context().close()
})
