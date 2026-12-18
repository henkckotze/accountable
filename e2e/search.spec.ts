import type { Page } from '@playwright/test'
import { apiGet, expect, rangeLine, test } from './fixtures'

// The top bar's search (common.md, Search): any organization, contact or deal by part of its name, in
// any case, opened from the list (criterion 4).

type Found = { count: number; results: { id: number; name: string }[] }
type Search = { organizations: Found; contacts: Found; deals: Found }

const box = (page: Page) => page.getByRole('combobox', { name: 'Search' })
const results = (page: Page) => page.getByRole('listbox', { name: 'Search results' })

test('an organization, a contact and a deal are each found by part of a name, in any case, and opened', async ({ page }) => {
  await page.goto('/')

  // An organization, chosen with the mouse.
  await box(page).fill('RIGHTLINE LOG')
  await expect(results(page).getByRole('group', { name: 'Organizations 1' })).toBeVisible()
  await results(page).getByRole('option', { name: /^Brightline Logistics/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeVisible()
  await expect(box(page)).toHaveValue('')
  await expect(results(page)).toBeHidden()

  // A contact, chosen with Enter: the first result is the one that starts with the text.
  await box(page).fill('sarah ch')
  await expect(results(page).getByRole('option', { name: /^Sarah Chen/ })).toBeVisible()
  await expect(results(page)).toHaveAttribute('data-for', 'sarah ch')
  await box(page).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeVisible()

  // A deal, chosen with the arrow keys: it comes after the organization of the same name.
  await box(page).fill('bRiGhTlInE')
  await expect(results(page)).toHaveAttribute('data-for', 'bRiGhTlInE')
  await expect(results(page).getByRole('group', { name: /^Deals/ })).toBeVisible()
  const options = await results(page).getByRole('option').allTextContents()
  const place = options.findIndex((option) => option.startsWith('Brightline renewal'))
  expect(place).toBeGreaterThan(0)
  for (let i = 0; i < place; i++) await box(page).press('ArrowDown')
  await expect(results(page).locator('[aria-selected="true"]')).toContainText('Brightline renewal')
  await box(page).press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Brightline renewal' })).toBeVisible()
})

test('Esc closes the list, and nothing matching says so', async ({ page }) => {
  await page.goto('/pipeline')
  await box(page).fill('zzzz-no-such-name')
  await expect(results(page)).toContainText("No organizations, contacts or deals match 'zzzz-no-such-name'")
  await box(page).press('Escape')
  await expect(results(page)).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
})

test('"Show all" opens the table with the same text in its search', async ({ page, request }) => {
  // The first letter pair that more than 5 contacts' names have.
  let text = ''
  let found: Search | undefined
  for (const pair of ['an', 'ar', 'el', 'er', 'in', 'on']) {
    found = await apiGet<Search>(request, `/search?q=${pair}`)
    text = pair
    if (found.contacts.count > 5) break
  }
  expect(found!.contacts.count).toBeGreaterThan(5)
  await page.goto('/')
  await box(page).fill(text)
  await results(page).getByRole('option', { name: `Show all ${found!.contacts.count} contacts` }).click()
  await expect(page).toHaveURL(new RegExp(`/contacts\\?q=${text}$`))
  await expect(page.getByRole('searchbox', { name: 'Search contacts' })).toHaveValue(text)
  await expect(rangeLine(page)).toBeVisible()
  await expect(box(page)).toHaveValue('')
})
