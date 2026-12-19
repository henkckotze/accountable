import type { APIRequestContext, Browser, Page } from '@playwright/test'
import { JORDAN, MAYA, type Teammate } from './constants'
import { apiGet, expect, pinnedNow, signIn, test } from './fixtures'

// Your menu (common.md, Your menu): your name, which shows wherever you're shown, and your initials
// (criterion 3). Jordan, of the made-up teammates, has no name yet. Jordan is Read only (RBAC.md), so
// Jordan only looks and sets a name, on records the sample data says Jordan added.
test.use({ signedInAs: JORDAN })

type Ref = { id: number; name: string }
type AddedBy = { created_by: { id: string } | null }
type TimelinePage = { entries: { activity: AddedBy | null }[] }

const menuButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Your menu' })
const menu = (page: Page) => page.getByRole('menu', { name: 'Your menu' })
const addedLine = (page: Page) => page.getByText(/^Added by /)
const timelineEntries = (page: Page) => page.getByRole('list', { name: 'Timeline entries' }).locator(':scope > li')

/** A second browser, with its own sign-in. */
async function browserFor(browser: Browser, teammate: Teammate): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.clock.setSystemTime(pinnedNow())
  await signIn(page, teammate)
  return page
}

/** The first organization, A to Z, that the sample data says Jordan added. */
async function jordansOrganization(request: APIRequestContext): Promise<Ref> {
  for (const { id } of await apiGet<Ref[]>(request, '/organizations')) {
    const organization = await apiGet<Ref & AddedBy>(request, `/organizations/${id}`)
    if (organization.created_by?.id === JORDAN.id) return organization
  }
  throw new Error('The sample data has no organization that Jordan added')
}

/** A contact with an activity Jordan logged on its timeline, and where on the timeline it is. */
async function jordansActivity(request: APIRequestContext): Promise<{ contact: Ref; index: number }> {
  for (const contact of await apiGet<Ref[]>(request, '/contacts')) {
    const { entries } = await apiGet<TimelinePage>(request, `/contacts/${contact.id}/timeline`)
    const index = entries.findIndex((entry) => entry.activity?.created_by?.id === JORDAN.id)
    if (index >= 0) return { contact, index }
  }
  throw new Error('The sample data has no activity that Jordan logged')
}

test('until a name is set, you are shown by your email address, with its first letter as your initial', async ({ page, request }) => {
  const organization = await jordansOrganization(request)
  await page.goto(`/organizations/${organization.id}`)
  await expect(addedLine(page)).toContainText(`Added by ${JORDAN.email} on `)
  await expect(menuButton(page)).toHaveText('J')

  await menuButton(page).click()
  await expect(menu(page)).toContainText(JORDAN.email)
  await expect(menu(page)).toContainText('Read only')
  await expect(menu(page).getByRole('menuitem', { name: 'Set your name' })).toBeVisible()
})

test('setting your name changes your initials and the "Added by" lines, for you and your teammates', async ({ page, request, browser }) => {
  const organization = await jordansOrganization(request)
  const maya = await browserFor(browser, MAYA)
  await maya.goto(`/organizations/${organization.id}`)
  await expect(addedLine(maya)).toContainText(`Added by ${JORDAN.email} on `)

  await page.goto(`/organizations/${organization.id}`)
  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Set your name' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your name' })
  await dialog.getByLabel('Name').fill('Jordan Reyes')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Name saved' })).toBeVisible()
  await expect(dialog).toBeHidden()

  // At once, without a reload: the initials and the line under the header.
  await expect(menuButton(page)).toHaveText('JR')
  await expect(addedLine(page)).toContainText('Added by Jordan Reyes on ')
  await menuButton(page).click()
  await expect(menu(page)).toContainText('Jordan Reyes')
  await expect(menu(page).getByRole('menuitem', { name: 'Change your name' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Maya sees the new name once the page reloads.
  await maya.reload()
  await expect(addedLine(maya)).toContainText('Added by Jordan Reyes on ')

  // Kept after a reload, and changed again with "Change your name".
  await page.reload()
  await expect(menuButton(page)).toHaveText('JR')
  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Change your name' }).click()
  await expect(dialog.getByLabel('Name')).toHaveValue('Jordan Reyes')
  await dialog.getByLabel('Name').fill('Jo')
  await dialog.getByLabel('Name').press('Enter')
  await expect(menuButton(page)).toHaveText('J')
  await expect(addedLine(page)).toContainText('Added by Jo on ')
  await maya.context().close()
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
  const { contact, index } = await jordansActivity(request)
  await page.goto(`/contacts/${contact.id}`)
  const entry = timelineEntries(page).nth(index)
  await expect(entry).toContainText(`Logged by ${JORDAN.email}`)

  await menuButton(page).click()
  await menu(page).getByRole('menuitem', { name: 'Set your name' }).click()
  const dialog = page.getByRole('dialog', { name: 'Your name' })
  await dialog.getByLabel('Name').fill('Jordan Reyes')
  await dialog.getByRole('button', { name: 'Save name' }).click()
  await expect(dialog).toBeHidden()
  await expect(entry).toContainText('Logged by Jordan Reyes')
})
