import { expect, test } from './fixtures'

// Maya, whom the tests sign in as, is an admin, so the top bar ends with Users (RBAC.md).
test('the app opens at / with the five sections and, for an admin, Users in the top bar', async ({ page }) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'Sections' })
  await expect(nav.getByRole('link')).toHaveText(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline', 'Users'])
  await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

  // The browser's clock is pinned to the same day as the backend's.
  const today = await page.evaluate(() => {
    const d = new Date()
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
  })
  expect(today).toEqual([2026, 12, 15])
})

test('each section has its own page title', async ({ page }) => {
  await page.goto('/')
  for (const name of ['Organizations', 'Contacts', 'Deals', 'Pipeline', 'Dashboard']) {
    await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name }).click()
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
  }
})
