// Light mode, screen by screen, compared pixel for pixel with the baselines taken on main before dark
// mode was built (docs/changes/dark-mode/light-compare/). The top bar's search box and your menu's
// button are hidden with visibility: hidden, so the top bar behind them is still compared. Full page, at
// 1440 x 900. The fixtures sign in as Maya first.
//
// Two comparisons run on each screen. Playwright's toHaveScreenshot gives a diff image when they differ,
// but doesn't count pixels it takes for anti-aliasing, even at 0 pixels. So each screen is also taken
// with page.screenshot and checked byte for byte against the baseline: the same pixels give the same
// PNG. --update-snapshots writes that second screenshot as the baseline.

import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { APIRequestContext, Page } from '@playwright/test'
import { TODAY } from '../constants'
import { apiGet, expect, test } from '../fixtures'
import { freezeClock, openBoard, openDashboard, openRecord, openTable, settled } from './helpers'

type Deal = { id: number; stage: string; close_date: string; organization_id: number | null; main_contact_id: number }
type Organization = { id: number; name: string; contact_count: number }

const HIDE_CONTROLS = path.join(import.meta.dirname, 'hide-top-bar-controls.css')

async function shoot(page: Page, name: string) {
  const info = test.info()
  const baselinePath = info.snapshotPath(`${name}.png`, { kind: 'screenshot' })
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true, stylePath: HIDE_CONTROLS })

  const shot = await page.screenshot({
    fullPage: true,
    style: readFileSync(HIDE_CONTROLS, 'utf8'),
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
  })
  if (info.config.updateSnapshots === 'all' || info.config.updateSnapshots === 'changed') writeFileSync(baselinePath, shot)
  const same = shot.equals(readFileSync(baselinePath))
  if (!same) writeFileSync(info.outputPath(`${name}-exact-actual.png`), shot)
  expect(same, `${name}.png matches its baseline byte for byte`).toBe(true)
}

/** The records to show: the first late deal (so its page has the Late label), its main contact, and the organization with the most contacts. */
async function records(request: APIRequestContext) {
  const deals = await apiGet<Deal[]>(request, '/deals')
  const open = ['new', 'qualified', 'proposal', 'negotiation']
  const late = deals
    .filter((d) => open.includes(d.stage) && d.close_date < TODAY)
    .sort((a, b) => a.close_date.localeCompare(b.close_date) || a.id - b.id)[0]
  const organizations = await apiGet<Organization[]>(request, '/organizations')
  const busiest = [...organizations].sort((a, b) => b.contact_count - a.contact_count || a.name.localeCompare(b.name))[0]
  return { deal: late.id, contact: late.main_contact_id, organization: busiest.id }
}

test.beforeEach(async ({ page }) => {
  await freezeClock(page)
})

test('the five sections', async ({ page }) => {
  await openDashboard(page)
  await shoot(page, 'dashboard')
  await openTable(page, '/organizations', '1–24 of 24')
  await shoot(page, 'organizations')
  await openTable(page, '/contacts', '1–25 of 90')
  await shoot(page, 'contacts')
  await openTable(page, '/contacts?status=lead', '1–25 of 40')
  await shoot(page, 'contacts-leads')
  await openTable(page, '/deals', '1–25 of 75')
  await shoot(page, 'deals')
  await openBoard(page)
  await shoot(page, 'pipeline')
})

test('an organization, a contact and a deal', async ({ page, request }) => {
  const ids = await records(request)
  await openRecord(page, `/organizations/${ids.organization}`)
  await shoot(page, 'organization-page')
  await openRecord(page, `/contacts/${ids.contact}`)
  await shoot(page, 'contact-page')
  await openRecord(page, `/deals/${ids.deal}`)
  await shoot(page, 'deal-page')
})

test('the deal form, with a picker open and with its calendar open', async ({ page }) => {
  await openTable(page, '/deals', '1–25 of 75')
  await page.getByRole('button', { name: 'New deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await expect(dialog).toBeVisible()
  await settled(page)
  await shoot(page, 'deal-form')

  await dialog.getByRole('combobox', { name: 'Main contact' }).click()
  await expect(page.getByRole('option').first()).toBeVisible()
  await settled(page)
  await shoot(page, 'deal-form-picker')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option')).toHaveCount(0)

  await dialog.getByLabel('Close date').click()
  await expect(page.locator('[data-slot="calendar"]')).toBeVisible()
  await settled(page)
  await shoot(page, 'deal-form-calendar')
})

test('a delete dialog and the message after a save', async ({ page, request }) => {
  const ids = await records(request)
  await openRecord(page, `/deals/${ids.deal}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('alertdialog')).toContainText("This can't be undone.")
  await settled(page)
  await shoot(page, 'delete-dialog')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('dialog', { name: 'Edit deal' }).getByRole('button', { name: 'Save changes' }).click()
  await expect(page.locator('[data-sonner-toast]')).toHaveText('Deal updated')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await settled(page)
  await shoot(page, 'message')
})

test('a tooltip, a row under the pointer and a focused button', async ({ page }) => {
  await openTable(page, '/organizations', '1–24 of 24')
  const row = page.locator('main table tbody tr').first()
  await row.getByRole('button', { name: /^Edit / }).hover()
  await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible()
  await settled(page)
  await shoot(page, 'tooltip')

  // Radix closes a tooltip on the first pointer move after the pointer leaves, so move twice.
  await row.locator('td').nth(1).hover({ position: { x: 10, y: 10 } })
  await row.locator('td').nth(1).hover({ position: { x: 20, y: 10 } })
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0)
  await settled(page)
  await shoot(page, 'row-hover')

  await page.mouse.move(0, 0)
  const button = page.getByRole('button', { name: 'New organization' })
  await button.focus()
  expect(await button.evaluate((el) => el.matches(':focus-visible')), 'the button shows its focus ring').toBe(true)
  await settled(page)
  await shoot(page, 'focused-button')
})

test('the loading shapes, with the API held back', async ({ page, request }) => {
  const ids = await records(request)
  await page.route('**/api/**', () => {})
  for (const [name, path] of [
    ['loading-dashboard', '/'],
    ['loading-table', '/organizations'],
    ['loading-record', `/deals/${ids.deal}`],
    ['loading-board', '/pipeline'],
  ]) {
    await page.goto(path)
    await expect(page.getByRole('status', { name: 'Loading' }).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await shoot(page, name)
  }
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})
