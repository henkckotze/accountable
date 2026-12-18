import { type APIRequestContext, type Locator, type Page, type PlaywrightWorkerArgs, test as base, expect } from '@playwright/test'
import { API, APP_HOST, MAYA, PASSWORD, STAND_IN_AUTH, TODAY, type Teammate } from './constants'

export { expect }

type Dataset = 'sample' | 'large'
type Playwright = PlaywrightWorkerArgs['playwright']

/** A stand-in access token for the teammate, as Supabase Auth would give it after they sign in. */
export async function standInToken(playwright: Playwright, teammate: Teammate): Promise<string> {
  const context = await playwright.request.newContext()
  try {
    const response = await context.post(`${STAND_IN_AUTH}/token?grant_type=password`, {
      data: { email: teammate.email, password: PASSWORD },
    })
    expect(response.ok(), `sign in as ${teammate.email} through the stand-in`).toBe(true)
    return ((await response.json()) as { access_token: string }).access_token
  } finally {
    await context.dispose()
  }
}

/** API requests signed in as the teammate. */
export async function apiAs(playwright: Playwright, teammate: Teammate): Promise<APIRequestContext> {
  const token = await standInToken(playwright, teammate)
  return playwright.request.newContext({ extraHTTPHeaders: { Authorization: `Bearer ${token}` } })
}

export const signInButton = (page: Page) => page.getByRole('button', { name: 'Sign in', exact: true })

/** Fills in the sign-in screen that's showing, and signs in. */
export async function fillInSignIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await signInButton(page).click()
}

/** Signs in through the sign-in screen, and waits for the app. */
export async function signIn(page: Page, teammate: Teammate) {
  await page.goto('/')
  await fillInSignIn(page, teammate.email)
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
}

const allowed = new WeakMap<Page, RegExp[]>()

/** Lets one expected console message through, such as the error logged by a deliberately failed save. */
export function allowConsoleMessage(page: Page, pattern: RegExp) {
  allowed.set(page, [...(allowed.get(page) ?? []), pattern])
}

/** Now, moved by a whole number of days so that it falls on TODAY: the same shift the backend makes. */
export function pinnedNow(): number {
  const real = new Date()
  const [y, m, d] = TODAY.split('-').map(Number)
  const target = new Date(y, m - 1, d).getTime()
  const realDay = new Date(real.getFullYear(), real.getMonth(), real.getDate()).getTime()
  const days = Math.round((target - realDay) / 86_400_000)
  return real.getTime() + days * 86_400_000
}

export const test = base.extend<{ dataset: Dataset; signedInAs: Teammate | null }>({
  dataset: ['sample', { option: true }],
  /** Who each test signs in as, through the sign-in screen, before it starts. Null: nobody. */
  signedInAs: [MAYA, { option: true }],

  // The tests' own API requests are signed in as Maya.
  request: async ({ playwright }, use) => {
    const request = await apiAs(playwright, MAYA)
    await use(request)
    await request.dispose()
  },

  page: async ({ page, request, dataset, signedInAs }, use) => {
    const reset = await request.post(`${API}/test/reset`, { data: { dataset }, timeout: 60_000 })
    expect(reset.ok(), `reset to the ${dataset} data`).toBe(true)

    // The browser's "today" is the backend's, and time still moves.
    await page.clock.setSystemTime(pinnedNow())

    const problems: string[] = []
    page.on('console', (message) => {
      const type = message.type()
      if (type !== 'error' && type !== 'warning') return
      const text = message.text()
      if ((allowed.get(page) ?? []).some((pattern) => pattern.test(text))) return
      problems.push(`console ${type}: ${text}`)
    })
    page.on('pageerror', (error) => problems.push(`uncaught error: ${error.message}`))
    page.on('request', (req) => {
      const url = new URL(req.url())
      if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return
      if (url.host !== APP_HOST) problems.push(`request left the computer: ${req.url()}`)
    })

    if (signedInAs) await signIn(page, signedInAs)
    await use(page)

    expect(problems, 'console errors and warnings, uncaught errors and outside requests').toEqual([])
  },
})

// ---------- API helpers: tests find the records they need through the API ----------

export async function apiGet<T = unknown>(request: APIRequestContext, path: string): Promise<T> {
  const response = await request.get(`${API}${path}`)
  expect(response.ok(), `GET ${path}`).toBe(true)
  return (await response.json()) as T
}

export async function apiSend<T = unknown>(
  request: APIRequestContext,
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(`${API}${path}`, { method, data })
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true)
  return (response.status() === 204 ? undefined : await response.json()) as T
}

// ---------- Page helpers ----------

/** The text of a figure, found by its accessible label, with spaces tidied. */
export async function readFigure(locator: Locator): Promise<string> {
  return ((await locator.textContent()) ?? '').replace(/\s+/g, ' ').trim()
}

/** Parses "$12,500" or "1,204" into a number. */
export function parseAmount(text: string): number {
  return Number(text.replace(/[^0-9.-]/g, ''))
}

/**
 * Drags with the mouse in small steps. dnd-kit starts a drag only after the pointer has moved 5px,
 * and Playwright's dragTo doesn't reliably start one.
 */
export async function dragTo(page: Page, from: Locator, to: Locator, position: 'center' | 'top' | 'bottom' = 'center') {
  await from.scrollIntoViewIfNeeded()
  const a = await from.boundingBox()
  if (!a) throw new Error('The card to drag is not visible')
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 2, a.y + a.height / 2 + 8, { steps: 4 })
  const b = await to.boundingBox()
  if (!b) throw new Error('The drop target is not visible')
  const y = position === 'top' ? b.y + 6 : position === 'bottom' ? b.y + b.height - 6 : b.y + b.height / 2
  await page.mouse.move(b.x + b.width / 2, y, { steps: 20 })
  await page.mouse.move(b.x + b.width / 2, y + 1, { steps: 2 })
  // dnd-kit works out what the card is over in a React render: let it happen before letting go.
  await nextFrames(page)
  await page.mouse.up()
}

/** Waits for the page to draw two frames, so React has rendered what the last input changed. */
export async function nextFrames(page: Page) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
}

// ---------- Table helpers ----------

/** The text of one column's cells on the table's current page. */
export async function columnTexts(page: Page, index: number): Promise<string[]> {
  return page
    .locator('main table tbody tr')
    .evaluateAll((rows, i) => rows.map((row) => (row.children[i]?.textContent ?? '').replace(/\s+/g, ' ').trim()), index)
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

/** Checks a column is in order, with empty cells last in both directions. */
export function expectSorted(values: string[], kind: 'text' | 'number' | 'date', desc: boolean) {
  const filled = values.filter((v) => v !== '')
  const firstEmpty = values.indexOf('')
  if (firstEmpty !== -1) expect(values.slice(firstEmpty).every((v) => v === ''), 'empty cells last').toBe(true)
  const key = (v: string) => (kind === 'number' ? parseAmount(v) : kind === 'date' ? Date.parse(v.replace(/Late$/, '').trim()) : v)
  for (let i = 1; i < filled.length; i++) {
    const a = key(filled[i - 1])
    const b = key(filled[i])
    const order = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b))
    expect(desc ? order >= 0 : order <= 0, `"${filled[i - 1]}" then "${filled[i]}" ${desc ? 'descending' : 'ascending'}`).toBe(true)
  }
}

/** Opens a record picker in a form and picks the option whose text matches. */
export async function pick(page: Page, field: string, search: string, option: string | RegExp = search) {
  await page.getByRole('combobox', { name: field }).click()
  await page.locator('[data-slot="command-input"]').fill(search) // the picker's, not the top bar's search
  await page.getByRole('option', { name: option }).first().click()
}

/** The "1–25 of 312" line under a table. */
export function rangeLine(page: Page) {
  return page.locator('main').getByText(/^\d[\d,]*–\d[\d,]* of \d[\d,]*$/)
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

/**
 * Opens a date field's calendar and picks a day ('YYYY-MM-DD') in the month it opens on. The calendar
 * names its days like "Friday, December 18th, 2026".
 */
export async function chooseDate(page: Page, field: Locator, date: string) {
  const [y, m, d] = date.split('-').map(Number)
  await field.click()
  await page.getByRole('button', { name: new RegExp(`${MONTHS[m - 1]} ${ordinal(d)}, ${y}`) }).click()
}

type TimelineItem = {
  kind: 'activity' | 'stage_changed' | 'became_customer'
  deal: { id: number; name: string } | null
  contact: { id: number; name: string } | null
  activity: { description: string } | null
  from_stage: string | null
  to_stage: string | null
}

const STAGE_NAMES: Record<string, string> = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', negotiation: 'Negotiation', won: 'Won', lost: 'Lost' }

/**
 * Checks a record page's timeline shows the API's first page of entries, newest first, each with
 * the label of the record it belongs to unless that is the page's own ("on <deal>", "with <contact>").
 */
export async function expectTimeline(page: Page, request: APIRequestContext, kind: 'organizations' | 'contacts' | 'deals', id: number) {
  const { entries } = await apiGet<{ entries: TimelineItem[] }>(request, `/${kind}/${id}/timeline`)
  expect(entries.length).toBeGreaterThan(0)
  const shown = page.getByRole('region', { name: 'Timeline' }).locator('ol > li')
  await expect(shown).toHaveCount(entries.length)
  for (const [i, entry] of entries.entries()) {
    const text =
      entry.kind === 'activity'
        ? entry.activity!.description
        : entry.kind === 'stage_changed'
          ? `Moved from ${STAGE_NAMES[entry.from_stage!]} to ${STAGE_NAMES[entry.to_stage!]}`
          : 'Became a customer'
    await expect(shown.nth(i)).toContainText(text)
    const label =
      entry.deal && !(kind === 'deals' && entry.deal.id === id)
        ? `on ${entry.deal.name}`
        : !entry.deal && entry.contact && !(kind === 'contacts' && entry.contact.id === id)
          ? `with ${entry.contact.name}`
          : null
    if (label) await expect(shown.nth(i).getByRole('link', { name: label })).toBeVisible()
    else await expect(shown.nth(i).getByRole('link')).toHaveCount(0)
  }
}
