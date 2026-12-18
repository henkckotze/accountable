import type { Browser, Page } from '@playwright/test'
import { JORDAN, MAYA, type Teammate } from './constants'
import { apiGet, expect, pinnedNow, signIn, test } from './fixtures'

// Your menu (common.md, Your menu): your name, which shows wherever you're shown, and your initials
// (criterion 3). Jordan, of the made-up teammates, has no name yet.
test.use({ signedInAs: JORDAN })

type Org = { id: number; name: string }

const menuButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Your menu' })
const menu = (page: Page) => page.getByRole('menu', { name: 'Your menu' })
const addedLine = (page: Page) => page.getByText(/^Added by /)

/** A second browser, with its own sign-in. */
async function browserFor(browser: Browser, teammate: Teammate): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.clock.setSystemTime(pinnedNow())
  await signIn(page, teammate)
  return page
}

async function addOrganization(page: Page, request: Parameters<typeof apiGet>[0], name: string): Promise<Org> {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog).toBeHidden()
  return (await apiGet<Org[]>(request, '/organizations')).find((o) => o.name === name)!
}

test('until a name is set, you are shown by your email address, with its first letter as your initial', async ({ page, request }) => {
  const zephyr = await addOrganization(page, request, 'Zephyr Analytics')
  await page.goto(`/organizations/${zephyr.id}`)
  await expect(addedLine(page)).toHaveText(`Added by ${JORDAN.email} on 15 Dec 2026.`)
  await expect(menuButton(page)).toHaveText('J')

  await menuButton(page).click()
  await expect(menu(page)).toContainText(JORDAN.email)
  await expect(menu(page).getByRole('menuitem', { name: 'Set your name' })).toBeVisible()
})

test('setting your name changes your initials and the "Added by" lines, for you and your teammates', async ({ page, request, browser }) => {
  const zephyr = await addOrganization(page, request, 'Zephyr Analytics')
  const maya = await browserFor(browser, MAYA)
  await maya.goto(`/organizations/${zephyr.id}`)
  await expect(addedLine(maya)).toHaveText(`Added by ${JORDAN.email} on 15 Dec 2026.`)

  await page.goto(`/organizations/${zephyr.id}`)
  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Set your name' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your name' })
  await dialog.getByLabel('Name').fill('Jordan Reyes')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Name saved' })).toBeVisible()
  await expect(dialog).toBeHidden()

  // At once, without a reload: the initials and the line under the header.
  await expect(menuButton(page)).toHaveText('JR')
  await expect(addedLine(page)).toHaveText('Added by Jordan Reyes on 15 Dec 2026.')
  await menuButton(page).click()
  await expect(menu(page)).toContainText('Jordan Reyes')
  await expect(menu(page).getByRole('menuitem', { name: 'Change your name' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Maya sees the new name once the page reloads.
  await maya.reload()
  await expect(addedLine(maya)).toHaveText('Added by Jordan Reyes on 15 Dec 2026.')

  // Kept after a reload, and changed again with "Change your name".
  await page.reload()
  await expect(menuButton(page)).toHaveText('JR')
  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Change your name' }).click()
  await expect(dialog.getByLabel('Name')).toHaveValue('Jordan Reyes')
  await dialog.getByLabel('Name').fill('Jo')
  await dialog.getByLabel('Name').press('Enter')
  await expect(menuButton(page)).toHaveText('J')
  await expect(addedLine(page)).toHaveText('Added by Jo on 15 Dec 2026.')
})

test('once set, a name can not be left empty', async ({ page }) => {
  await page.goto('/')
  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Set your name' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your name' })
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(dialog.getByText('Enter your name')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(menuButton(page)).toHaveText('J')
})

test('a changed name shows on the activities logged before it', async ({ page, request }) => {
  const sarah = (await apiGet<Org[]>(request, '/contacts')).find((c) => c.name === 'Sarah Chen')!
  await page.goto(`/contacts/${sarah.id}`)
  const form = page.getByRole('form', { name: 'Log activity' })
  await form.getByLabel('Description').fill('Walked through the pricing sheet')
  await form.getByRole('button', { name: 'Log activity' }).click()
  const entry = page.getByRole('region', { name: 'Timeline' }).locator('ol > li').first()
  await expect(entry).toContainText(`Logged by ${JORDAN.email}`)

  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Set your name' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your name' })
  await dialog.getByLabel('Name').fill('Jordan Reyes')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(dialog).toBeHidden()
  await expect(entry).toContainText('Logged by Jordan Reyes')

  await page.goto('/')
  const recent = page.getByRole('list', { name: 'Recent activity entries' }).getByRole('listitem').first()
  await expect(recent).toContainText('Walked through the pricing sheet')
  await expect(recent).toContainText('Jordan Reyes')
})
