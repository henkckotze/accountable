import type { Page, Request } from '@playwright/test'
import { apiGet, expect, nextFrames, test } from './fixtures'

// Spec 9, on the large data set: 500 organizations, 2,000 contacts, 1,000 deals, 5,000 activities.
test.use({ dataset: 'large' })

const SCREEN_LIMIT = 500
const CHANGE_LIMIT = 300
const DROP_LIMIT = 100
const API_LIMIT = 200

/**
 * Times something inside the page: from the browser's own timestamp on the event that starts it (a
 * click, an input, a pointer release) to the first frame painted after `done` holds. `done` is a
 * JavaScript expression checked on every frame.
 */
async function timed(page: Page, eventType: string, done: string, act: () => Promise<void>): Promise<number> {
  await page.evaluate(
    ({ eventType, done }) => {
      const holds = new Function(`return (${done})`) as () => boolean
      const w = window as unknown as { __timed: Promise<number> }
      w.__timed = new Promise<number>((resolve, reject) => {
        let start: number | null = null
        document.addEventListener(eventType, (event) => (start ??= event.timeStamp), { capture: true, once: true })
        const deadline = performance.now() + 15_000
        const check = () => {
          if (start !== null && holds()) {
            // This frame holds the result; a timeout set now runs once it has been painted.
            const began = start
            setTimeout(() => resolve(performance.now() - began), 0)
            return
          }
          if (performance.now() > deadline) return reject(new Error(`Timed out waiting for ${done}`))
          requestAnimationFrame(check)
        }
        requestAnimationFrame(check)
      })
    },
    { eventType, done },
  )
  await act()
  return page.evaluate(() => (window as unknown as { __timed: Promise<number> }).__timed)
}

/** The text of the table's "1–25 of 2,000" line, as a page-side expression. */
const RANGE = `[...document.querySelectorAll('main p, main span, main div')].find((el) => el.childElementCount === 0 && /^\\d[\\d,]*–\\d[\\d,]* of \\d[\\d,]*$/.test(el.textContent))?.textContent`
const ROWS = `document.querySelectorAll('main tbody tr').length`

/** Every API call the page makes, with how long it took to answer. */
function recordApiTimes(page: Page) {
  const times: { url: string; ms: number }[] = []
  page.on('requestfinished', (request: Request) => {
    if (!request.url().includes('/api/')) return
    times.push({ url: `${request.method()} ${new URL(request.url()).pathname}`, ms: request.timing().responseEnd })
  })
  return times
}

const SCREENS = [
  { name: 'Dashboard', done: `document.querySelectorAll('section[aria-label="Figures"] [data-figure="value"]').length === 4 && !!document.querySelector('.recharts-area-curve') && !!document.querySelector('.recharts-bar-rectangle')` },
  { name: 'Organizations', done: `${RANGE} === '1–25 of 500' && ${ROWS} === 25` },
  { name: 'Contacts', done: `${RANGE} === '1–25 of 2,000' && ${ROWS} === 25` },
  { name: 'Deals', done: `${RANGE} === '1–25 of 1,000' && ${ROWS} === 25` },
  // The board: the figures, and in every column the cards that fit in view (five at 900px). Each
  // column opens with its first 24 cards and fills in the rest straight after (BoardColumn).
  {
    name: 'Pipeline',
    done: `!!document.querySelector('[data-figure="open-value"]') && document.querySelectorAll('main section[data-stage]').length === 6 && [...document.querySelectorAll('main section[data-stage]')].every((column) => column.querySelectorAll('[data-deal-id]').length >= Math.min(5, Number(column.querySelector('[data-figure="count"]').textContent.replace(/,/g, ''))))`,
  },
]

const nav = (page: Page) => page.getByRole('navigation', { name: 'Sections' })

/** Opens every screen once, so the development server has compiled everything (plan, Risk 7). */
async function openEachScreenOnce(page: Page) {
  await page.goto('/')
  for (const screen of SCREENS) {
    await nav(page).getByRole('link', { name: screen.name }).click()
    await page.waitForFunction(screen.done, undefined, { timeout: 15_000 })
  }
  await page.waitForFunction(ALL_CARDS, undefined, { timeout: 15_000 })
}

const ALL_CARDS = `document.querySelectorAll('[data-deal-id]').length === 1000`

test('each screen shows its data within 500 ms of being opened', async ({ page, request }) => {
  const api = recordApiTimes(page)
  await openEachScreenOnce(page)
  const results: string[] = []

  // Each list and the board, opened from the top bar with nothing loaded yet: a fresh page on the
  // "doesn't exist" screen, which loads no data, so the time includes fetching the screen's data.
  for (const screen of SCREENS) {
    await page.goto('/nowhere')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const ms = await timed(page, 'click', screen.done, () => nav(page).getByRole('link', { name: screen.name }).click())
    results.push(`${screen.name}: ${ms.toFixed(0)} ms`)
    expect.soft(ms, `${screen.name} opened in ${ms.toFixed(0)} ms`).toBeLessThan(SCREEN_LIMIT)
    // The rest of the board's cards follow within a second.
    if (screen.name === 'Pipeline') await page.waitForFunction(ALL_CARDS, undefined, { timeout: 1_000 })
  }

  // Each kind of record page, opened from its list (whose data is loaded; the record's isn't).
  const deal = (await apiGet<{ id: number; name: string }[]>(request, '/deals'))[0]
  const contact = (await apiGet<{ id: number; name: string }[]>(request, '/contacts'))[0]
  const organization = (await apiGet<{ id: number; name: string }[]>(request, '/organizations'))[0]
  for (const [list, record] of [
    ['deals', deal],
    ['contacts', contact],
    ['organizations', organization],
  ] as const) {
    await page.goto(`/${list}?q=${encodeURIComponent(record.name)}`)
    const link = page.getByRole('link', { name: record.name, exact: true }).first()
    await expect(link).toBeVisible()
    const done = `document.querySelector('h1')?.textContent?.includes(${JSON.stringify(record.name)}) && !!document.querySelector('ol[aria-label="Timeline entries"] li')`
    const ms = await timed(page, 'click', done, () => link.click())
    results.push(`${list} record: ${ms.toFixed(0)} ms`)
    expect.soft(ms, `a ${list} record page opened in ${ms.toFixed(0)} ms`).toBeLessThan(SCREEN_LIMIT)
  }

  console.log(results.join('\n'))
  const slow = api.filter((call) => call.ms >= API_LIMIT)
  expect(slow, 'API calls slower than 200 ms').toEqual([])
})

test('search, sort, the status filter and page changes show their results within 300 ms', async ({ page }) => {
  const api = recordApiTimes(page)
  await openEachScreenOnce(page)
  const results: string[] = []
  const check = (what: string, ms: number) => {
    results.push(`${what}: ${ms.toFixed(0)} ms`)
    expect.soft(ms, `${what} took ${ms.toFixed(0)} ms`).toBeLessThan(CHANGE_LIMIT)
  }

  for (const [section, total] of [
    ['Contacts', '2,000'],
    ['Deals', '1,000'],
    ['Organizations', '500'],
  ] as const) {
    await nav(page).getByRole('link', { name: section }).click()
    await page.waitForFunction(`${RANGE} === '1–25 of ${total}'`)
    const search = page.getByLabel(`Search ${section.toLowerCase()}`)

    // Search: a name from the first page entered, and the list narrows to it.
    const name = (await page.locator('main tbody tr').first().locator('td').first().textContent())!.trim()
    check(`${section} search`, await timed(page, 'input', `!!${RANGE} && ${RANGE} !== '1–25 of ${total}'`, () => search.fill(name)))
    await search.fill('')
    await page.waitForFunction(`${RANGE} === '1–25 of ${total}'`)

    // Sort: the first column, both ways.
    const header = page.locator('main thead th').first()
    const first = await page.locator('main tbody tr').first().textContent()
    check(
      `${section} sort`,
      await timed(page, 'click', `document.querySelector('main thead th').getAttribute('aria-sort') !== 'none' && document.querySelector('main tbody tr').textContent !== ${JSON.stringify(first)}`, () =>
        header.getByRole('button').click(),
      ),
    )
    const sorted = await page.locator('main tbody tr').first().textContent()
    check(
      `${section} sort the other way`,
      await timed(page, 'click', `document.querySelector('main tbody tr').textContent !== ${JSON.stringify(sorted)}`, () => header.getByRole('button').click()),
    )

    // Page: the next 25.
    check(`${section} next page`, await timed(page, 'click', `${RANGE} === '26–50 of ${total}'`, () => page.getByRole('button', { name: 'Next page' }).click()))
  }

  // The Contacts status filter.
  await nav(page).getByRole('link', { name: 'Contacts' }).click()
  await page.waitForFunction(`${RANGE} === '1–25 of 2,000'`)
  const customers = page.getByRole('group', { name: 'Status' }).getByRole('button', { name: /^Customers/ })
  check(
    'Contacts status filter',
    await timed(page, 'click', `document.querySelector('[role="group"][aria-label="Status"] [aria-pressed="true"]')?.textContent?.startsWith('Customers') && ${RANGE} !== '1–25 of 2,000'`, () => customers.click()),
  )

  console.log(results.join('\n'))
  expect(api.filter((call) => call.ms >= API_LIMIT), 'API calls slower than 200 ms').toEqual([])
})

test("the top bar's search shows its results within 300 ms of a key press", async ({ page }) => {
  const api = recordApiTimes(page)
  await page.goto('/')
  const box = page.getByRole('combobox', { name: 'Search' })
  await box.click()
  const shown = (text: string) => `document.querySelector('[cmdk-list]:not([hidden])')?.dataset.for === ${JSON.stringify(text)}`
  const results: string[] = []
  let typed = ''
  // Each key press of a name, from the first letter, which matches the most names.
  for (const key of ['s', 'a', 'r', 'a', 'h']) {
    typed += key
    const ms = await timed(page, 'input', shown(typed), () => page.keyboard.press(key))
    results.push(`Search "${typed}": ${ms.toFixed(0)} ms`)
    expect.soft(ms, `search for "${typed}" took ${ms.toFixed(0)} ms`).toBeLessThan(CHANGE_LIMIT)
  }
  console.log(results.join('\n'))
  expect(api.filter((call) => call.ms >= API_LIMIT), 'API calls slower than 200 ms').toEqual([])
})

test('a card dropped on the board updates the figures within 100 ms', async ({ page }) => {
  const api = recordApiTimes(page)
  await openEachScreenOnce(page)
  const results: string[] = []

  for (const [from, to] of [
    ['New', 'Qualified'],
    ['Qualified', 'Won'],
    ['Proposal', 'Lost'],
    ['Negotiation', 'New'],
  ] as const) {
    const column = (name: string) => page.getByRole('region', { name, exact: true })
    const card = column(from).locator('[data-deal-id]').first()
    const target = column(to).locator('[data-deal-id]').first()
    await card.scrollIntoViewIfNeeded()
    const before = await column(to).locator('[data-figure="count"]').textContent()
    const a = (await card.boundingBox())!
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(a.x + a.width / 2 + 2, a.y + a.height / 2 + 8, { steps: 4 })
    const b = (await target.boundingBox())!
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 })
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 1, { steps: 2 })
    await nextFrames(page)
    const saved = page.waitForResponse((r) => r.url().includes('/move'))
    // From letting go to the target column's count changing.
    const done = `document.querySelector('section[aria-label="${to}"] [data-figure="count"]')?.textContent !== ${JSON.stringify(before)}`
    const ms = await timed(page, 'pointerup', done, () => page.mouse.up())
    await saved
    results.push(`${from} to ${to}: ${ms.toFixed(0)} ms`)
    expect.soft(ms, `the drop from ${from} to ${to} updated the figures in ${ms.toFixed(0)} ms`).toBeLessThan(DROP_LIMIT)
    // Let the message and the reload after the save settle before the next drag.
    await page.waitForTimeout(500)
  }

  console.log(results.join('\n'))
  expect(api.filter((call) => call.ms >= API_LIMIT), 'API calls slower than 200 ms').toEqual([])
})
