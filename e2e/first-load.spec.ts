import { allowConsoleMessage, expect, rangeLine, test } from './fixtures'

test('opening the app lands on the dashboard, dated today, with a figure in each tile', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.locator('h1 + p')).toHaveText('15 Dec 2026')
  const tiles = page.getByRole('region', { name: 'Figures' }).getByRole('group')
  await expect(tiles).toHaveCount(4)
  for (const [name, pattern] of [
    ['Revenue won', /^\$[1-9][\d,]*$/],
    ['Open pipeline', /^\$[1-9][\d,]*$/],
    ['Expected revenue', /^\$[1-9][\d,]*$/],
    ['Win rate', /^\d{1,3}%$/],
  ] as const) {
    await expect(page.getByRole('group', { name }).locator('[data-figure="value"]')).toHaveText(pattern)
  }
})

test('each section shows the sample data', async ({ page }) => {
  await page.goto('/organizations')
  await expect(rangeLine(page)).toHaveText('1–24 of 24')
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Contacts' }).click()
  await expect(rangeLine(page)).toHaveText('1–25 of 90')
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Deals' }).click()
  await expect(rangeLine(page)).toHaveText('1–25 of 75')
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Pipeline' }).click()
  const stages = ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
  await expect(page.locator('main section[data-stage]')).toHaveCount(6)
  expect(await page.locator('main section[data-stage]').evaluateAll((columns) => columns.map((c) => c.getAttribute('aria-label')))).toEqual(stages)
  await expect(page.locator('[data-deal-id]')).toHaveCount(75)
  let total = 0
  for (const stage of stages) {
    const column = page.getByRole('region', { name: stage, exact: true })
    const count = Number(await column.locator('[data-figure="count"]').textContent())
    await expect(column.locator('[data-deal-id]')).toHaveCount(count)
    total += count
  }
  expect(total).toBe(75)
})

test("a missing record's address says it doesn't exist, with a link back", async ({ page }) => {
  // Chrome itself logs the API's 404 for a record that isn't there; the page can't stop that.
  allowConsoleMessage(page, /Failed to load resource: the server responded with a status of 404 \(Not Found\)/)
  for (const [path, kind, list] of [
    ['/deals/99999', 'deal', 'deals'],
    ['/contacts/99999', 'contact', 'contacts'],
    ['/organizations/99999', 'organization', 'organizations'],
    ['/deals/not-a-number', 'deal', 'deals'],
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: `This ${kind} doesn't exist. It may have been deleted.` })).toBeVisible()
    await page.getByRole('link', { name: `Back to ${list}` }).click()
    await expect(page).toHaveURL(new RegExp(`/${list}$`))
  }
})
