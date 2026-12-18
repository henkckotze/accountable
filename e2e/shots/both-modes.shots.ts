// The dashboard and the pipeline in light mode and in dark mode, saved in docs/changes/dark-mode/ for
// the change's success criterion 3. Framed like the mockups in docs/mockups/: the dashboard full page,
// the pipeline 1440 x 900. The top bar's search box and your menu's button are in the shots, as the user
// sees them. The fixtures sign in as Maya first.

import path from 'node:path'
import type { Page } from '@playwright/test'
import { expect, test } from '../fixtures'
import { freezeClock, openBoard, openDashboard } from './helpers'

const OUT = path.resolve(import.meta.dirname, '../../docs/changes/dark-mode')

for (const mode of ['light', 'dark'] as const) {
  test.describe(`${mode} mode`, () => {
    test.beforeEach(async ({ page }) => {
      await freezeClock(page)
      await page.addInitScript((stored) => localStorage.setItem('accountable-mode', stored), mode)
    })

    async function inMode(page: Page) {
      await expect(page.locator('html')).toHaveClass(mode === 'dark' ? /\bdark\b/ : /^(?!.*\bdark\b)/)
    }

    test('the dashboard', async ({ page }) => {
      await openDashboard(page)
      await inMode(page)
      await page.screenshot({ path: path.join(OUT, `dashboard-${mode}.png`), fullPage: true, animations: 'disabled', caret: 'hide' })
    })

    test('the pipeline', async ({ page }) => {
      await openBoard(page)
      await inMode(page)
      await page.screenshot({ path: path.join(OUT, `pipeline-${mode}.png`), animations: 'disabled', caret: 'hide' })
    })
  })
}
