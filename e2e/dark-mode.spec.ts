import type { Page } from '@playwright/test'
import { apiGet, expect, test } from './fixtures'

// The colours, as Chrome reports them.
const LIGHT_PAGE = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_PAGE = 'rgb(4, 35, 46)' // #04232E
const BLACK = 'rgb(0, 0, 0)'
const MIDNIGHT = 'rgb(7, 59, 76)' // #073B4C
const SEA_MIST = 'rgb(205, 216, 219)' // #CDD8DB
const DARK_MUTED_INK = 'rgb(147, 171, 180)' // #93ABB4

const modeButton = (page: Page) => page.getByRole('banner').locator('[data-slot="mode-button"]')

async function expectDark(page: Page) {
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
  await expect(modeButton(page)).toHaveAccessibleName('Switch to light mode')
}

async function expectLight(page: Page) {
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE)
  await expect(modeButton(page)).toHaveAccessibleName('Switch to dark mode')
}

async function openDashboard(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Open pipeline' })).toBeVisible()
}

test('with nothing stored, the app opens in light mode', async ({ page }) => {
  await openDashboard(page)
  await expectLight(page)
})

test('a click switches to dark mode at once, without a reload: dark page, black panels, Sea Mist text', async ({ page }) => {
  await openDashboard(page)
  await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true))

  await modeButton(page).click()
  await expectDark(page)
  await expect(page.getByRole('region', { name: 'Open pipeline' })).toHaveCSS('background-color', BLACK)
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toHaveCSS('color', SEA_MIST)
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true)
})

test('dark mode is kept after a reload, on every section and on a record page', async ({ page, request }) => {
  const [deal] = await apiGet<{ id: number }[]>(request, '/deals')
  await openDashboard(page)
  await modeButton(page).click()
  await expectDark(page)

  for (const path of ['/', '/organizations', '/contacts', '/deals', '/pipeline', `/deals/${deal.id}`]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectDark(page)
  }
})

test('switching back to light mode is kept after a reload too', async ({ page }) => {
  await openDashboard(page)
  await modeButton(page).click()
  await expectDark(page)
  await modeButton(page).click()
  await expectLight(page)
  await page.reload()
  await expectLight(page)
})

test('an unexpected stored value opens in light mode', async ({ page }) => {
  await openDashboard(page)
  await page.evaluate(() => localStorage.setItem('accountable-mode', 'banana'))
  await page.reload()
  await expectLight(page)
})

test("with dark stored, the page is dark before the app's script has run", async ({ page }) => {
  await openDashboard(page)
  await page.evaluate(() => localStorage.setItem('accountable-mode', 'dark'))

  // Hold the app's script back for a second.
  let release!: () => void
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/src/main.tsx', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
  await page.waitForTimeout(1000)
  expect(await page.locator('#root').innerHTML(), 'the app has not appeared yet').toBe('')
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)

  release()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expectDark(page)
})

test('in dark mode, dialogs and messages are Midnight, and chart labels use the dark secondary text colour', async ({ page, request }) => {
  const [deal] = await apiGet<{ id: number }[]>(request, '/deals')
  await openDashboard(page)
  await modeButton(page).click()
  await expectDark(page)

  const revenue = page.getByRole('region', { name: 'Revenue won' })
  await expect(revenue.locator('.recharts-cartesian-axis-tick-value').first()).toHaveCSS('fill', DARK_MUTED_INK)
  await expect(revenue.locator('svg text', { hasText: /^Jan$/ })).toHaveCSS('fill', DARK_MUTED_INK)

  await page.goto('/deals')
  await page.getByRole('button', { name: 'New deal' }).click()
  await expect(page.getByRole('dialog', { name: 'New deal' })).toHaveCSS('background-color', MIDNIGHT)
  await page.keyboard.press('Escape')

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('dialog', { name: 'Edit deal' }).getByRole('button', { name: 'Save changes' }).click()
  const message = page.locator('[data-sonner-toast]').filter({ hasText: 'Deal updated' })
  await expect(message).toHaveCSS('background-color', MIDNIGHT)
  await expect(message).toHaveCSS('color', SEA_MIST)
})
