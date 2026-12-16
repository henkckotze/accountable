import type { APIRequestContext, Page } from '@playwright/test'
import { TODAY } from './constants'
import { apiGet, chooseDate, expect, test } from './fixtures'

type Stage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
type Deal = { id: number; name: string; stage: Stage; value: number; probability: number; close_date: string; main_contact_id: number }
type FollowUp = { id: number; description: string; follow_up_date: string }
type Entry = { kind: string; activity: { description: string } | null; from_stage: string | null; to_stage: string | null }
type Dashboard = {
  months: { month: string; revenue_won: number; won: number; lost: number }[]
  funnel: { stage: Stage; value: number }[]
  follow_ups: { overdue: FollowUp[]; due_soon: FollowUp[] }
  recent_activity: Entry[]
}

const OPEN: Stage[] = ['new', 'qualified', 'proposal', 'negotiation']
const NAMES: Record<Stage, string> = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', negotiation: 'Negotiation', won: 'Won', lost: 'Lost' }

// Formats worked out here, apart from the app: whole dollars rounded half up, and whole percentages.
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const percent = (n: number) => `${Math.round(n)}%`
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/** The last 12 months: from the first day of the month 11 months back to the end of this month. */
function inLast12Months(date: string): boolean {
  const [y, m] = TODAY.split('-').map(Number)
  const first = y * 12 + (m - 1) - 11
  const start = `${Math.floor(first / 12)}-${String((first % 12) + 1).padStart(2, '0')}-01`
  return date >= start && date <= `${TODAY.slice(0, 7)}-31`
}

/** Every dashboard figure that can be worked out from the list of deals. */
async function expectedFigures(request: APIRequestContext) {
  const deals = await apiGet<Deal[]>(request, '/deals')
  const open = deals.filter((d) => OPEN.includes(d.stage))
  const won = deals.filter((d) => d.stage === 'won' && inLast12Months(d.close_date))
  const lost = deals.filter((d) => d.stage === 'lost' && inLast12Months(d.close_date))
  const expected = (list: Deal[]) => sum(list.map((d) => (d.value * d.probability) / 100))
  const value = (list: Deal[]) => sum(list.map((d) => d.value))
  return {
    revenueWon: value(won),
    won: won.length,
    lost: lost.length,
    openCount: open.length,
    openValue: value(open),
    openExpected: expected(open),
    byStage: OPEN.map((stage) => {
      const list = open.filter((d) => d.stage === stage)
      return { stage, count: list.length, value: value(list), expected: expected(list) }
    }),
  }
}

const tile = (page: Page, name: string) => page.getByRole('group', { name })
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true })

async function expectTiles(page: Page, f: Awaited<ReturnType<typeof expectedFigures>>) {
  await expect(tile(page, 'Revenue won').locator('[data-figure="value"]')).toHaveText(money(f.revenueWon))
  await expect(tile(page, 'Revenue won').locator('[data-figure="note"]')).toHaveText(`From ${f.won} deals won`)
  await expect(tile(page, 'Open pipeline').locator('[data-figure="value"]')).toHaveText(money(f.openValue))
  await expect(tile(page, 'Open pipeline').locator('[data-figure="note"]')).toHaveText(`${f.openCount} open deals`)
  await expect(tile(page, 'Expected revenue').locator('[data-figure="value"]')).toHaveText(money(f.openExpected))
  await expect(tile(page, 'Expected revenue')).toContainText(`${percent((f.openExpected / f.openValue) * 100)} of open value`)
  await expect(tile(page, 'Win rate').locator('[data-figure="value"]')).toHaveText(percent((f.won / (f.won + f.lost)) * 100))
  await expect(tile(page, 'Win rate').locator('[data-figure="note"]')).toHaveText(`${f.won} won, ${f.lost} lost`)
}

test('the tiles and the open pipeline panel equal the figures worked out from the deals', async ({ page, request }) => {
  const f = await expectedFigures(request)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
  await expect(page.locator('h1 + p')).toHaveText('15 Dec 2026')
  await expectTiles(page, f)
  await expect(tile(page, 'Revenue won')).toContainText('Last 12 months')
  await expect(tile(page, 'Win rate')).toContainText('Last 12 months')

  const pipeline = panel(page, 'Open pipeline')
  for (const row of f.byStage) {
    const tr = pipeline.locator(`tr[data-stage="${row.stage}"]`)
    await expect(tr.getByRole('rowheader')).toHaveText(NAMES[row.stage])
    await expect(tr.locator('[data-figure="count"]')).toHaveText(String(row.count))
    await expect(tr.locator('[data-figure="value"]')).toHaveText(money(row.value))
    await expect(tr.locator('[data-figure="expected"]')).toHaveText(money(row.expected))
  }
  const total = pipeline.locator('tr[data-stage="total"]')
  await expect(total).toContainText('All open stages')
  await expect(total.locator('[data-figure="count"]')).toHaveText(String(f.openCount))
  await expect(total.locator('[data-figure="value"]')).toHaveText(money(f.openValue))
  await expect(total.locator('[data-figure="expected"]')).toHaveText(money(f.openExpected))
})

test('the funnel, the charts, follow-ups and recent activity equal the dashboard API', async ({ page, request }) => {
  const data = await apiGet<Dashboard>(request, '/dashboard')
  await page.goto('/')

  const funnel = panel(page, 'Sales funnel')
  expect(data.funnel.map((row) => row.stage)).toEqual(['new', 'qualified', 'proposal', 'negotiation', 'won'])
  for (const row of data.funnel) {
    const tr = funnel.locator(`tr[data-stage="${row.stage}"]`)
    await expect(tr.getByRole('rowheader')).toHaveText(NAMES[row.stage])
    await expect(tr.locator('[data-figure="value"]')).toHaveText(money(row.value))
    await expect(tr.locator('[data-figure="share"]')).toHaveText(percent((row.value / data.funnel[0].value) * 100))
  }

  // The line chart, with the 12-month total; the bar chart, with a pair of bars a month.
  const revenue = panel(page, 'Revenue won')
  await expect(revenue.locator('[data-figure="total"]')).toHaveText(money(sum(data.months.map((m) => m.revenue_won))))
  await expect(revenue.locator('.recharts-area-curve')).toHaveCount(1)
  await expect(revenue.locator('circle[data-month]')).toHaveCount(12)
  await expect(revenue.getByText('so far', { exact: true })).toBeVisible()
  const closed = panel(page, 'Deals closed')
  // The legend comes first; the table after it gives screen readers the same figures.
  await expect(closed.getByText('Won', { exact: true }).first()).toBeVisible()
  await expect(closed.getByText('Lost', { exact: true }).first()).toBeVisible()
  await expect(closed.getByRole('table', { name: 'Deals won and lost each month' }).locator('tbody tr')).toHaveCount(12)
  await expect(revenue.getByRole('table', { name: 'Revenue won each month' }).locator('tbody tr')).toHaveCount(12)
  const bars = data.months.filter((m) => m.won > 0).length + data.months.filter((m) => m.lost > 0).length
  await expect(closed.locator('.recharts-bar-rectangle path')).toHaveCount(bars)

  // The follow-ups, in the API's order: overdue oldest first, the next 7 days soonest first.
  const followUps = panel(page, 'Follow-ups')
  for (const [group, items] of [
    ['Overdue', data.follow_ups.overdue],
    ['Next 7 days', data.follow_ups.due_soon],
  ] as const) {
    const section = followUps.getByRole('region', { name: group })
    await expect(section.locator('[data-figure="count"]')).toHaveText(String(items.length))
    await expect(section.locator('li')).toHaveCount(items.length)
    for (const [i, item] of items.entries()) await expect(section.locator('li').nth(i)).toContainText(item.description)
    const dates = await section.locator('[data-figure="date"]').allTextContents()
    expect(dates.map((d) => Date.parse(d))).toEqual(dates.map((d) => Date.parse(d)).toSorted((a, b) => a - b))
  }

  // The 10 newest entries, of every kind.
  const recent = panel(page, 'Recent activity').locator('li')
  expect(data.recent_activity).toHaveLength(10)
  await expect(recent).toHaveCount(10)
  for (const [i, entry] of data.recent_activity.entries()) {
    const text =
      entry.kind === 'activity'
        ? entry.activity!.description
        : entry.kind === 'stage_changed'
          ? `Moved from ${NAMES[entry.from_stage as Stage]} to ${NAMES[entry.to_stage as Stage]}`
          : 'Became a customer'
    await expect(recent.nth(i)).toContainText(text)
  }
})

test("the line chart's tooltip reads like \"Nov 2026: $84,000 from 3 deals\"", async ({ page, request }) => {
  const data = await apiGet<Dashboard>(request, '/dashboard')
  const nov = data.months.find((m) => m.month === '2026-11')!
  await page.goto('/')
  const revenue = panel(page, 'Revenue won')
  await revenue.locator('circle[data-month="2026-11"]').hover()
  await expect(page.getByText(`Nov 2026: ${money(nov.revenue_won)} from ${nov.won} deals`, { exact: true })).toBeVisible()
  const dec = data.months.at(-1)!
  await revenue.locator(`circle[data-month="${dec.month}"]`).hover()
  await expect(page.getByText(`Dec 2026 (so far): ${money(dec.revenue_won)} from ${dec.won} deals`, { exact: true })).toBeVisible()
})

test('winning a deal changes revenue won, the win rate, the open pipeline and recent activity', async ({ page, request }) => {
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Fleet tablets, 85 units')!
  expect(deal.stage).toBe('proposal')
  const before = await expectedFigures(request)
  await page.goto('/')
  await expectTiles(page, before)

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit deal' })
  await dialog.getByRole('radiogroup', { name: 'Stage' }).getByRole('radio', { name: 'Won' }).click()
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Deal updated')).toBeVisible()
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Dashboard' }).click()

  const after = await expectedFigures(request)
  expect(after.revenueWon).toBe(before.revenueWon + deal.value)
  expect(after.won).toBe(before.won + 1)
  expect(after.openValue).toBe(before.openValue - deal.value)
  await expectTiles(page, after)
  await expect(panel(page, 'Open pipeline').locator('tr[data-stage="proposal"] [data-figure="count"]')).toHaveText(
    String(before.byStage[2].count - 1),
  )
  // The stage change is among the newest entries, linked to the deal (with "Became a customer" if the contact wasn't one).
  const newest = panel(page, 'Recent activity').locator('li').filter({ hasText: 'Moved from Proposal to Won' })
  await expect(newest).toHaveCount(1)
  await expect(newest.getByRole('link', { name: deal.name })).toHaveAttribute('href', `/deals/${deal.id}`)
  const index = await panel(page, 'Recent activity')
    .locator('li')
    .evaluateAll((items) => items.findIndex((li) => li.textContent?.includes('Moved from Proposal to Won')))
  expect(index).toBeLessThan(2)
})

test('a new follow-up due tomorrow appears under Next 7 days, soonest first', async ({ page, request }) => {
  const sam = (await apiGet<{ id: number; name: string }[]>(request, '/contacts')).find((c) => c.name === 'Sam Whitaker')!
  await page.goto(`/contacts/${sam.id}`)
  const form = page.getByRole('form', { name: 'Log activity' })
  await form.getByLabel('Description').fill('Send the signed copy back')
  await chooseDate(page, form.getByLabel('Follow up on'), '2026-12-16')
  await form.getByRole('button', { name: 'Log activity' }).click()
  await expect(page.getByText('Activity logged')).toBeVisible()

  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Dashboard' }).click()
  const soon = panel(page, 'Follow-ups').getByRole('region', { name: 'Next 7 days' })
  const item = soon.locator('li').filter({ hasText: 'Send the signed copy back' })
  await expect(item).toContainText('16 Dec 2026')
  await expect(item.getByRole('link', { name: 'Sam Whitaker' })).toHaveAttribute('href', `/contacts/${sam.id}`)
  await expect(soon.locator('[data-figure="count"]')).toHaveText('8')
  const dates = await soon.locator('[data-figure="date"]').allTextContents()
  expect(dates.map((d) => Date.parse(d))).toEqual(dates.map((d) => Date.parse(d)).toSorted((a, b) => a - b))
})

test('marking a follow-up done removes it, and Undo brings it back', async ({ page, request }) => {
  const data = await apiGet<Dashboard>(request, '/dashboard')
  const oldest = data.follow_ups.overdue[0]
  await page.goto('/')
  const overdue = panel(page, 'Follow-ups').getByRole('region', { name: 'Overdue' })
  await expect(overdue.locator('li').first()).toContainText(oldest.description)
  await overdue.getByRole('checkbox', { name: `Mark done: ${oldest.description}` }).click()
  await expect(overdue.locator('li').filter({ hasText: oldest.description })).toHaveCount(0)
  await expect(overdue.locator('[data-figure="count"]')).toHaveText(String(data.follow_ups.overdue.length - 1))
  await expect(page.getByText('Follow-up marked done')).toBeVisible()
  await expect
    .poll(async () => (await apiGet<Dashboard>(request, '/dashboard')).follow_ups.overdue.some((f) => f.id === oldest.id))
    .toBe(false)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(overdue.locator('li').first()).toContainText(oldest.description)
  await expect(overdue.locator('[data-figure="count"]')).toHaveText(String(data.follow_ups.overdue.length))
})
