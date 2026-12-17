import type { Page } from '@playwright/test'
import { TODAY } from '../constants'
import { expect, nextFrames, rangeLine } from '../fixtures'

/**
 * The moment every screenshot run happens at: 10:00 on the pinned day, in this computer's time zone.
 * The backend's clock is stopped at the same moment (frozen_backend.py), so the data is the same each run.
 */
export const FROZEN_AT = (() => {
  const [y, m, d] = TODAY.split('-').map(Number)
  return new Date(y, m - 1, d, 10, 0, 0)
})()

/** Stops the browser's clock, so the times a page shows (such as Happened) don't move between runs. */
export async function freezeClock(page: Page) {
  await page.clock.setFixedTime(FROZEN_AT)
}

/**
 * Waits until nothing is loading, the fonts are in, every animation that ends has ended (such as a
 * dialog's fade and zoom) and React has drawn what it has.
 */
export async function settled(page: Page) {
  await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished),
    ),
  )
  await nextFrames(page)
}

export async function openDashboard(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Figures' })).toBeVisible()
  // Both charts have drawn: the line's 12 points and the bar chart's bars.
  await expect(page.locator('circle[data-month]')).toHaveCount(12)
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeVisible()
  await settled(page)
}

export async function openTable(page: Page, path: string, range: string) {
  await page.goto(path)
  await expect(rangeLine(page)).toHaveText(range)
  await settled(page)
}

export async function openBoard(page: Page) {
  await page.goto('/pipeline')
  // Each column shows its first cards, then the rest straight after: wait for every card.
  await expect(page.locator('[data-deal-id]')).toHaveCount(75)
  await settled(page)
}

/** A record page, once its details and its timeline are in. */
export async function openRecord(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('region', { name: 'Timeline' }).locator('ol > li').first()).toBeVisible()
  await settled(page)
}
