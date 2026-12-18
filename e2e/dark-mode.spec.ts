import type { Page } from '@playwright/test'
import { apiGet, expect, test } from './fixtures'

// The colours, as Chrome reports them.
const LIGHT_PAGE = 'rgb(240, 244, 245)' // #F0F4F5
const DARK_PAGE = 'rgb(4, 35, 46)' // #04232E
const BLACK = 'rgb(0, 0, 0)'
const MIDNIGHT = 'rgb(7, 59, 76)' // #073B4C
const SEA_MIST = 'rgb(205, 216, 219)' // #CDD8DB
const DARK_MUTED_INK = 'rgb(147, 171, 180)' // #93ABB4

type Theme = 'Light' | 'Dark' | 'System'

/** Chooses the theme in your menu (common.md, Your menu). */
async function chooseTheme(page: Page, theme: Theme) {
  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('menu', { name: 'Your menu' }).getByRole('menuitemradio', { name: theme }).click()
  await expect(page.getByRole('menu')).toBeHidden()
}

/** The theme with the tick beside it in your menu. */
async function expectTicked(page: Page, theme: Theme) {
  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await expect(page.getByRole('menuitemradio', { name: theme })).toBeChecked()
  await page.keyboard.press('Escape')
}

async function expectDark(page: Page) {
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
}

async function expectLight(page: Page) {
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE)
}

async function openDashboard(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Open pipeline' })).toBeVisible()
}

test('with nothing stored, the app opens in light mode, with Light ticked', async ({ page }) => {
  await openDashboard(page)
  await expectLight(page)
  await expectTicked(page, 'Light')
})

test('choosing Dark switches at once, without a reload: dark page, black panels, Sea Mist text', async ({ page }) => {
  await openDashboard(page)
  await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true))

  await chooseTheme(page, 'Dark')
  await expectDark(page)
  await expectTicked(page, 'Dark')
  await expect(page.getByRole('region', { name: 'Open pipeline' })).toHaveCSS('background-color', BLACK)
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toHaveCSS('color', SEA_MIST)
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true)
})

test('dark mode is kept after a reload, on every section and on a record page', async ({ page, request }) => {
  const [deal] = await apiGet<{ id: number }[]>(request, '/deals')
  await openDashboard(page)
  await chooseTheme(page, 'Dark')
  await expectDark(page)

  for (const path of ['/', '/organizations', '/contacts', '/deals', '/pipeline', `/deals/${deal.id}`]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectDark(page)
  }
})

test('switching back to Light is kept after a reload too', async ({ page }) => {
  await openDashboard(page)
  await chooseTheme(page, 'Dark')
  await expectDark(page)
  await chooseTheme(page, 'Light')
  await expectLight(page)
  await page.reload()
  await expectLight(page)
  await expectTicked(page, 'Light')
})

test('System follows the colour scheme of the device, at once when it changes, and after a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openDashboard(page)
  await expectLight(page)
  await chooseTheme(page, 'System')
  await expectDark(page)
  await expectTicked(page, 'System')

  await page.emulateMedia({ colorScheme: 'light' })
  await expectLight(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expectDark(page)

  await page.reload()
  await expectDark(page)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.reload()
  await expectLight(page)
  await expectTicked(page, 'System')
})

test('with Dark chosen, the device changing to light changes nothing', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openDashboard(page)
  await chooseTheme(page, 'Dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expectDark(page)
})

test('a choice stored before System came carries on', async ({ page }) => {
  await openDashboard(page)
  await page.evaluate(() => localStorage.setItem('accountable-mode', 'dark'))
  await page.reload()
  await expectDark(page)
  await expectTicked(page, 'Dark')
})

test('the theme stays after signing out, and the sign-in screen is in it', async ({ page }) => {
  await openDashboard(page)
  await chooseTheme(page, 'Dark')
  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  await expectDark(page)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible()
  await expectDark(page)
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

test("with system stored and the device dark, the page is dark before the app's script has run", async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await openDashboard(page)
  await page.evaluate(() => localStorage.setItem('accountable-mode', 'system'))
  await page.route('**/src/main.tsx', () => {}) // never answered, so the app never loads
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
  expect(await page.locator('#root').innerHTML(), 'the app has not appeared').toBe('')
})

test('in dark mode, dialogs and messages are Midnight, and chart labels use the dark secondary text colour', async ({ page, request }) => {
  const [deal] = await apiGet<{ id: number }[]>(request, '/deals')
  await openDashboard(page)
  await chooseTheme(page, 'Dark')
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
