import type { Page, Route } from '@playwright/test'
import { allowConsoleMessage, apiGet, dragTo, expect, nextFrames, pick, test } from './fixtures'
import { TODAY } from './constants'

type Deal = { id: number; name: string; stage: string; probability: number; close_date: string; main_contact: { id: number; name: string } }
type Contact = { id: number; name: string; status: string }

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const column = (page: Page, stage: string) => page.getByRole('region', { name: stage, exact: true })

/** A card, found by the deal's name (its label is "name, $value"). */
const card = (page: Page, stage: string, name: string) =>
  column(page, stage).getByRole('button', { name: new RegExp(`^${escape(name)}, \\$`) })

/** The deal names in a column, top to bottom. */
function cardNames(page: Page, stage: string): Promise<string[]> {
  return column(page, stage)
    .locator('[data-deal-id]')
    .evaluateAll((cards) => cards.map((c) => (c.getAttribute('aria-label') ?? '').replace(/, \$[\d,.]+$/, '')))
}

async function columnFigures(page: Page, stage: string) {
  const region = column(page, stage)
  const text = async (figure: string) => (await region.locator(`[data-figure="${figure}"]`).textContent())?.trim()
  const figures = { count: await text('count'), value: await text('value') }
  // Won and Lost have no expected revenue.
  if ((await region.locator('[data-figure="expected"]').count()) === 0) return figures
  return { ...figures, expected: await text('expected') }
}

async function boardFigures(page: Page) {
  const text = async (figure: string) => (await page.locator(`[data-figure="${figure}"]`).textContent())?.trim()
  return { value: await text('open-value'), expected: await text('open-expected'), count: await text('open-count') }
}

const liveRegion = (page: Page) => page.locator('[id^="DndLiveRegion"]')

/** Runs an action that moves a card, and waits for the move to be saved. */
async function andSaved(page: Page, action: () => Promise<unknown>) {
  const response = page.waitForResponse((r) => r.url().includes('/move') && r.request().method() === 'POST')
  await action()
  expect((await response).ok(), 'the move was saved').toBe(true)
}

async function openBoard(page: Page) {
  await page.goto('/pipeline')
  await expect(column(page, 'Lost').locator('[data-deal-id]').first()).toBeVisible()
}

test('drag a card to another column: the figures change before the save finishes, and stay after a reload', async ({ page, request }) => {
  await openBoard(page)
  expect(await boardFigures(page)).toEqual({ value: '$996,650', expected: '$421,903', count: '30' })
  expect(await columnFigures(page, 'New')).toEqual({ count: '9', value: '$239,800', expected: '$23,980' })
  expect(await columnFigures(page, 'Proposal')).toEqual({ count: '7', value: '$232,600', expected: '$114,540' })
  await expect(card(page, 'New', 'Dock scanner refresh')).toContainText('10%')

  // Hold the save, to see the figures change before it finishes.
  let release!: () => void
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/api/deals/*/move', async (route: Route) => {
    await held
    await route.continue()
  })

  await dragTo(page, card(page, 'New', 'Dock scanner refresh'), card(page, 'Proposal', 'Site office network'))
  const moved = card(page, 'Proposal', 'Dock scanner refresh')
  await expect(moved).toContainText('50%')
  expect(await boardFigures(page)).toEqual({ value: '$996,650', expected: '$429,303', count: '30' })
  expect(await columnFigures(page, 'New')).toEqual({ count: '8', value: '$221,300', expected: '$22,130' })
  expect(await columnFigures(page, 'Proposal')).toEqual({ count: '8', value: '$251,100', expected: '$123,790' })
  const shown = await cardNames(page, 'Proposal')
  expect(shown.indexOf('Dock scanner refresh')).toBe(1)

  const saved = page.waitForResponse('**/api/deals/*/move')
  release()
  expect((await saved).ok()).toBe(true)
  await expect(page).toHaveURL(/\/pipeline$/) // letting go of a card doesn't open it

  await page.reload()
  await expect(card(page, 'Proposal', 'Dock scanner refresh')).toContainText('50%')
  expect(await cardNames(page, 'Proposal')).toEqual(shown)
  expect(await boardFigures(page)).toEqual({ value: '$996,650', expected: '$429,303', count: '30' })
  expect(await columnFigures(page, 'New')).toEqual({ count: '8', value: '$221,300', expected: '$22,130' })
  expect(await columnFigures(page, 'Proposal')).toEqual({ count: '8', value: '$251,100', expected: '$123,790' })

  // The Deals list shows the new stage and probability.
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Deals' }).click()
  await page.getByRole('searchbox').fill('dock scanner')
  const row = page.getByRole('row', { name: /Dock scanner refresh/ })
  await expect(row).toContainText('Proposal')
  await expect(row).toContainText('50%')
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Dock scanner refresh')!
  expect(deal).toMatchObject({ stage: 'proposal', probability: 50 })
})

test('drag a card lower and higher in its own column: it stays there after a reload', async ({ page }) => {
  await openBoard(page)
  const before = await cardNames(page, 'Proposal')
  const [first, second, third] = before

  // Down: the first card onto the third.
  await andSaved(page, () => dragTo(page, card(page, 'Proposal', first), card(page, 'Proposal', third)))
  const afterDown = [second, third, first, ...before.slice(3)]
  await expect.poll(() => cardNames(page, 'Proposal')).toEqual(afterDown)

  // Up: the card now third onto the first.
  await andSaved(page, () => dragTo(page, card(page, 'Proposal', first), card(page, 'Proposal', second)))
  await expect.poll(() => cardNames(page, 'Proposal')).toEqual(before)

  // And once more, so the reload has something to keep: the second card to the top.
  await andSaved(page, () => dragTo(page, card(page, 'Proposal', second), card(page, 'Proposal', first)))
  const afterUp = [second, first, ...before.slice(2)]
  await expect.poll(() => cardNames(page, 'Proposal')).toEqual(afterUp)
  // Moving within a column changes no figures.
  expect(await columnFigures(page, 'Proposal')).toEqual({ count: '7', value: '$232,600', expected: '$114,540' })

  await page.reload()
  await expect.poll(() => cardNames(page, 'Proposal')).toEqual(afterUp)
  await expect(page).toHaveURL(/\/pipeline$/)
})

test.describe('with room below the cards', () => {
  test.use({ viewport: { width: 1440, height: 1700 } })

  test('drag a card below the last card of another column: it goes to the bottom, and stays there', async ({ page }) => {
    await openBoard(page)
    const negotiation = await cardNames(page, 'Negotiation')
    const last = card(page, 'Negotiation', negotiation[negotiation.length - 1])
    const box = (await last.boundingBox())!

    const source = card(page, 'New', 'Dock scanner refresh')
    const a = (await source.boundingBox())!
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(a.x + a.width / 2 + 2, a.y + a.height / 2 + 8, { steps: 4 })
    // Well below the last card, in the column's empty space.
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 120, { steps: 20 })
    await nextFrames(page)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 121, { steps: 2 })
    await nextFrames(page)
    await andSaved(page, () => page.mouse.up())

    const expected = [...negotiation, 'Dock scanner refresh']
    await expect.poll(() => cardNames(page, 'Negotiation')).toEqual(expected)
    await expect(card(page, 'Negotiation', 'Dock scanner refresh')).toContainText('75%')

    await page.reload()
    await expect.poll(() => cardNames(page, 'Negotiation')).toEqual(expected)
  })
})

test('move cards with the keyboard: Space picks up, the arrows move, Space drops', async ({ page }) => {
  await openBoard(page)
  const before = await cardNames(page, 'New')

  // Down one place in its own column.
  await card(page, 'New', before[0]).focus()
  await page.keyboard.press('Space')
  await expect(liveRegion(page)).toHaveText(`Picked up ${before[0]} in New, place 1 of 9.`)
  await page.keyboard.press('ArrowDown')
  await expect(liveRegion(page)).toHaveText(`${before[0]} is over in New, place 2 of 9.`)
  await andSaved(page, () => page.keyboard.press('Space'))
  await expect(liveRegion(page)).toHaveText(`Dropped ${before[0]} in New, place 2 of 9.`)
  const afterDown = [before[1], before[0], ...before.slice(2)]
  await expect.poll(() => cardNames(page, 'New')).toEqual(afterDown)
  // The card keeps the focus, so it can be moved again.
  await expect(card(page, 'New', before[0])).toBeFocused()

  // Right, into the next column. (Each key waits for the last one's announcement, as a person would:
  // dnd-kit measures the card in the render after it's picked up.)
  await page.keyboard.press('Space')
  await expect(liveRegion(page)).toHaveText(`Picked up ${before[0]} in New, place 2 of 9.`)
  await page.keyboard.press('ArrowRight')
  await expect(liveRegion(page)).toContainText('in Qualified')
  await andSaved(page, () => page.keyboard.press('Space'))
  await expect(card(page, 'Qualified', before[0])).toContainText('25%')
  expect(await columnFigures(page, 'New')).toMatchObject({ count: '8' })
  expect(await columnFigures(page, 'Qualified')).toMatchObject({ count: '9' })
  const qualified = await cardNames(page, 'Qualified')

  // Escape puts a card back.
  await card(page, 'Qualified', qualified[1]).focus()
  await page.keyboard.press('Space')
  await expect(liveRegion(page)).toHaveText(`Picked up ${qualified[1]} in Qualified, place 2 of 9.`)
  await page.keyboard.press('ArrowDown')
  await expect(liveRegion(page)).toHaveText(`${qualified[1]} is over in Qualified, place 3 of 9.`)
  await page.keyboard.press('Escape')
  await expect(liveRegion(page)).toContainText("It's back where it was.")
  expect(await cardNames(page, 'Qualified')).toEqual(qualified)

  await page.reload()
  await expect.poll(() => cardNames(page, 'Qualified')).toEqual(qualified)
  expect(await cardNames(page, 'New')).toEqual(before.slice(1))
})

test('a click or Enter on a card opens the deal', async ({ page, request }) => {
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Server room rebuild')!
  await openBoard(page)
  await card(page, 'Negotiation', 'Server room rebuild').click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Server room rebuild' })).toBeVisible()

  await page.goBack()
  await card(page, 'Negotiation', 'Server room rebuild').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
})

test('the + in a column adds a deal at that stage, at the top', async ({ page, request }) => {
  await openBoard(page)
  await page.getByRole('button', { name: 'New deal in Negotiation' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await expect(dialog.getByRole('radio', { name: 'Negotiation' })).toHaveAttribute('aria-checked', 'true')
  await expect(dialog.getByLabel('Probability')).toHaveValue('75')
  await dialog.getByLabel('Name').fill('Meeting room screens')
  await pick(page, 'Main contact', 'marcus', /Marcus Webb/)
  await dialog.getByLabel('Value').fill('12,000')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(page.getByText('Deal added')).toBeVisible()

  await expect.poll(async () => (await cardNames(page, 'Negotiation'))[0]).toBe('Meeting room screens')
  const added = card(page, 'Negotiation', 'Meeting room screens')
  await expect(added).toContainText('$12,000')
  await expect(added).toContainText('75%')
  await expect(added).toContainText('Northgate Logistics')
  expect(await columnFigures(page, 'Negotiation')).toEqual({ count: '7', value: '$313,400', expected: '$236,070' })
  expect(await boardFigures(page)).toEqual({ value: '$1,008,650', expected: '$430,903', count: '31' })
  expect((await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Meeting room screens')).toMatchObject({ stage: 'negotiation' })
})

test('late cards show "Late"; closed and future ones don\'t', async ({ page, request }) => {
  const deals = await apiGet<Deal[]>(request, '/deals')
  const late = deals.filter((d) => !['won', 'lost'].includes(d.stage) && d.close_date < TODAY)
  expect(late.length).toBe(4)
  await openBoard(page)
  await expect(page.locator('[data-deal-id]').filter({ hasText: /Late$/ })).toHaveCount(4)
  await expect(card(page, 'Proposal', 'Site office network')).toContainText('1 Dec 2026')
  await expect(card(page, 'Proposal', 'Site office network')).toContainText('Late')
  await expect(card(page, 'New', 'Dock scanner refresh')).not.toContainText('Late')
  // A won deal's close date is in the past, but it isn't late.
  await expect(column(page, 'Won').locator('[data-deal-id]').first()).not.toContainText('Late')
})

test('drop on Won: the message, today\'s close date, and the contact becomes a customer', async ({ page, request }) => {
  const contacts = await apiGet<Contact[]>(request, '/contacts')
  expect(contacts.find((c) => c.name === 'Ben Carter')?.status).toBe('lead')
  expect(contacts.find((c) => c.name === 'Sarah Chen')?.status).toBe('customer')
  await openBoard(page)
  const won = await cardNames(page, 'Won')

  await dragTo(page, card(page, 'New', 'Shop floor Wi-Fi survey'), card(page, 'Won', won[1]))
  await expect(page.getByText('Marked as won. Close date set to 15 Dec 2026. Ben Carter is now a customer.')).toBeVisible()
  const moved = card(page, 'Won', 'Shop floor Wi-Fi survey')
  await expect(moved).toContainText('100%')
  await expect(moved).toContainText('15 Dec 2026')
  expect(await columnFigures(page, 'Won')).toMatchObject({ count: '31' })
  const after = await apiGet<Contact[]>(request, '/contacts')
  expect(after.find((c) => c.name === 'Ben Carter')?.status).toBe('customer')
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Shop floor Wi-Fi survey')!
  expect(deal).toMatchObject({ stage: 'won', probability: 100, close_date: TODAY })

  // A contact who is a customer already: no last sentence.
  await dragTo(page, card(page, 'Qualified', 'Brightline renewal'), card(page, 'Won', won[1]))
  await expect(page.getByText('Marked as won. Close date set to 15 Dec 2026.', { exact: true })).toBeVisible()
})

test('drop on Lost: the message, and today\'s close date', async ({ page, request }) => {
  await openBoard(page)
  const lost = await cardNames(page, 'Lost')
  await dragTo(page, card(page, 'New', 'Classroom laptops, 120 units'), card(page, 'Lost', lost[1]))
  await expect(page.getByText('Marked as lost. Close date set to 15 Dec 2026.', { exact: true })).toBeVisible()
  const moved = card(page, 'Lost', 'Classroom laptops, 120 units')
  await expect(moved).toContainText('0%')
  await expect(moved).toContainText('15 Dec 2026')
  expect(await columnFigures(page, 'New')).toEqual({ count: '8', value: '$143,800', expected: '$14,380' })
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Classroom laptops, 120 units')!
  expect(deal).toMatchObject({ stage: 'lost', probability: 0, close_date: TODAY })
})

test('a won deal moved back to Proposal is open again, with its past close date and an Edit deal button', async ({ page, request }) => {
  await openBoard(page)
  const name = (await cardNames(page, 'Won'))[0]
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === name)!
  expect(deal.close_date < TODAY).toBe(true)

  await dragTo(page, card(page, 'Won', name), card(page, 'Proposal', 'Site office network'))
  await expect(page.getByText(`${name} is open again, and its close date has passed.`)).toBeVisible()
  const moved = card(page, 'Proposal', name)
  await expect(moved).toContainText('50%')
  await expect(moved).toContainText('Late')

  await page.getByRole('button', { name: 'Edit deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit deal' })
  await expect(dialog.getByLabel('Name')).toHaveValue(name)
  await expect(dialog.getByRole('radio', { name: 'Proposal' })).toHaveAttribute('aria-checked', 'true')
})

test('a failed save puts the card back and says so', async ({ page, request }) => {
  allowConsoleMessage(page, /Failed to load resource: the server responded with a status of 500 \(Internal Server Error\)/)
  await page.route('**/api/deals/*/move', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"failed on purpose"}' }))
  await openBoard(page)
  const newBefore = await cardNames(page, 'New')
  const proposalBefore = await cardNames(page, 'Proposal')

  await dragTo(page, card(page, 'New', 'Dock scanner refresh'), card(page, 'Proposal', 'Site office network'))
  await expect(page.getByText("Couldn't move the deal. Try again.")).toBeVisible()
  await expect.poll(() => cardNames(page, 'New')).toEqual(newBefore)
  expect(await cardNames(page, 'Proposal')).toEqual(proposalBefore)
  await expect(card(page, 'New', 'Dock scanner refresh')).toContainText('10%')
  expect(await boardFigures(page)).toEqual({ value: '$996,650', expected: '$421,903', count: '30' })
  expect(await columnFigures(page, 'New')).toEqual({ count: '9', value: '$239,800', expected: '$23,980' })
  // The server was never reached, and its banner stays away.
  await expect(page.getByText("Accountable isn't responding")).toHaveCount(0)
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Dock scanner refresh')!
  expect(deal).toMatchObject({ stage: 'new', probability: 10 })
})
