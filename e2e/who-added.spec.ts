import type { Browser, Page } from '@playwright/test'
import { SAM } from './constants'
import { apiGet, expect, pinnedNow, signIn, test } from './fixtures'

type Org = { id: number; name: string }

/** A second browser, with its own sign-in, for a teammate working at the same time. */
async function teammatePage(browser: Browser, teammate: typeof SAM): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  await page.clock.setSystemTime(pinnedNow())
  await signIn(page, teammate)
  return page
}

const addedLine = (page: Page) => page.getByText(/^Added by /)

test('one teammate adds a record and another changes it, and the line under the header says so', async ({ page, request, browser }) => {
  // Maya, signed in by the fixture, adds an organization.
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  await dialog.getByLabel('Name').fill('Zephyr Analytics')
  await dialog.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog).toBeHidden()
  const zephyr = (await apiGet<Org[]>(request, '/organizations')).find((o) => o.name === 'Zephyr Analytics')!
  await page.goto(`/organizations/${zephyr.id}`)
  await expect(addedLine(page)).toHaveText('Added by Maya Ortiz on 15 Dec 2026.')

  // Sam, in their own browser, changes it.
  const sam = await teammatePage(browser, SAM)
  await sam.goto(`/organizations/${zephyr.id}`)
  await sam.getByRole('main').getByRole('button', { name: 'Edit', exact: true }).click()
  const edit = sam.getByRole('dialog', { name: 'Edit organization' })
  await edit.getByLabel('Industry').fill('Software')
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await expect(edit).toBeHidden()
  const changed = 'Added by Maya Ortiz on 15 Dec 2026. Last changed by Sam Patel on 15 Dec 2026.'
  await expect(addedLine(sam)).toHaveText(changed)

  // Maya sees it too, once the page reloads.
  await page.reload()
  await expect(addedLine(page)).toHaveText(changed)
  await sam.context().close()
})

test("an activity says who logged it, on the record's timeline and on the dashboard", async ({ page, request, browser }) => {
  const sarah = (await apiGet<Org[]>(request, '/contacts')).find((c) => c.name === 'Sarah Chen')!
  const sam = await teammatePage(browser, SAM)
  await sam.goto(`/contacts/${sarah.id}`)
  const form = sam.getByRole('form', { name: 'Log activity' })
  await form.getByLabel('Description').fill('Walked through the pricing sheet')
  await form.getByRole('button', { name: 'Log activity' }).click()
  await expect(sam.getByText('Activity logged')).toBeVisible()
  const entry = sam.getByRole('region', { name: 'Timeline' }).locator('ol > li').first()
  await expect(entry).toContainText('Walked through the pricing sheet')
  await expect(entry).toContainText('Logged by Sam Patel')
  await sam.context().close()

  await page.goto('/')
  const recent = page.getByRole('list', { name: 'Recent activity entries' }).getByRole('listitem').first()
  await expect(recent).toContainText('Walked through the pricing sheet')
  await expect(recent).toContainText('Sam Patel')
})

test('the sample data shows who added each record', async ({ page, request }) => {
  const deals = await apiGet<Org[]>(request, '/deals')
  await page.goto(`/deals/${deals[0].id}`)
  await expect(addedLine(page)).toHaveText(/^Added by (Maya Ortiz|Sam Patel|Priya Nair|jordan@accountable\.example) on \d{1,2} \w{3} \d{4}\./)
})
