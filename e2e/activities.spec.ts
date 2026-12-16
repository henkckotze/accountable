import type { APIRequestContext, Page } from '@playwright/test'
import { apiGet, apiSend, chooseDate, dragTo, expect, pick, test } from './fixtures'

type Ref = { id: number; name: string }
type Contact = Ref & { organization_id: number | null }
type Deal = Ref & { main_contact_id: number; organization_id: number | null }
type Activity = { id: number; follow_up_done: boolean }

const timeline = (page: Page) => page.getByRole('region', { name: 'Timeline' })
const entries = (page: Page) => timeline(page).locator('ol > li')
const logForm = (page: Page) => page.getByRole('form', { name: 'Log activity' })

async function contactNamed(request: APIRequestContext, name: string) {
  return (await apiGet<Contact[]>(request, '/contacts')).find((c) => c.name === name)!
}
async function dealNamed(request: APIRequestContext, name: string) {
  return (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === name)!
}

test('log a note with a follow-up on a contact: it goes to the top, and its follow-up can be marked done', async ({ page, request }) => {
  const sarah = await contactNamed(request, 'Sarah Chen')
  await page.goto(`/contacts/${sarah.id}`)
  const form = logForm(page)
  await expect(form.getByRole('radio', { name: 'Note' })).toHaveAttribute('aria-checked', 'true')
  await expect(form.getByLabel('Happened')).toHaveText('15 Dec 2026')
  await form.getByLabel('Description').fill('Asked for a quote on 20 more scanners')
  await chooseDate(page, form.getByLabel('Follow up on'), '2026-12-18')
  await expect(form.getByLabel('Follow up on')).toHaveText('18 Dec 2026')
  await form.getByRole('button', { name: 'Log activity' }).click()
  await expect(page.getByText('Activity logged')).toBeVisible()

  const first = entries(page).first()
  await expect(first).toContainText('Asked for a quote on 20 more scanners')
  await expect(first).toContainText('15 Dec 2026')
  await expect(first).toContainText('Follow up 18 Dec 2026')
  // The form is ready for the next one.
  await expect(form.getByLabel('Description')).toHaveValue('')
  await expect(form.getByLabel('Follow up on')).toHaveText('No follow-up')

  await first.getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' }).click()
  await expect(first).toContainText('Done')
  await page.reload()
  await expect(entries(page).first()).toContainText('Done')
  await expect(entries(page).first().getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' })).toBeChecked()

  // Unticking undoes it.
  await entries(page).first().getByRole('checkbox', { name: 'Follow-up on 18 Dec 2026 done' }).click()
  await expect(entries(page).first()).toContainText('Follow up 18 Dec 2026')
})

test("a call logged on a deal shows on the deal, its main contact and its organization, and follows a new main contact", async ({ page, request }) => {
  const deal = await dealNamed(request, 'Fleet tablets, 85 units')
  const marcus = await contactNamed(request, 'Marcus Webb')
  const rachel = await contactNamed(request, 'Rachel Burns')
  expect(deal.main_contact_id).toBe(marcus.id)

  await page.goto(`/deals/${deal.id}`)
  const form = logForm(page)
  await form.getByRole('radio', { name: 'Call' }).click()
  await form.getByLabel('Description').fill('Agreed the rollout dates')
  await form.getByLabel('Description').press('Control+Enter') // saves, where Enter alone starts a new line
  const onDeal = entries(page).first()
  await expect(onDeal).toContainText('Agreed the rollout dates')
  await expect(onDeal).not.toContainText('on Fleet tablets') // the page's own record has no label

  await page.goto(`/contacts/${marcus.id}`)
  const onContact = entries(page).filter({ hasText: 'Agreed the rollout dates' })
  await expect(onContact).toContainText('on Fleet tablets, 85 units')
  await onContact.getByRole('link', { name: 'on Fleet tablets, 85 units' }).click()
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))

  await page.goto(`/organizations/${deal.organization_id}`)
  await expect(page.getByRole('form', { name: 'Log activity' })).toHaveCount(0) // logged on a contact or a deal
  await expect(entries(page).filter({ hasText: 'Agreed the rollout dates' })).toContainText('on Fleet tablets, 85 units')

  // A new main contact takes the deal's timeline with them.
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await pick(page, 'Main contact', 'rachel', /Rachel Burns/)
  await page.getByRole('dialog', { name: 'Edit deal' }).getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Deal updated')).toBeVisible()
  await page.goto(`/contacts/${rachel.id}`)
  await expect(entries(page).filter({ hasText: 'Agreed the rollout dates' })).toContainText('on Fleet tablets, 85 units')
  await page.goto(`/contacts/${marcus.id}`)
  await expect(timeline(page).locator('ol')).toBeVisible()
  await expect(entries(page).filter({ hasText: 'Agreed the rollout dates' })).toHaveCount(0)
})

test('edit and delete an activity', async ({ page, request }) => {
  const deal = await dealNamed(request, 'Server room rebuild')
  await apiSend(request, 'POST', '/activities', { type: 'call', deal_id: deal.id, description: 'Went over the floor plan' })
  await page.goto(`/deals/${deal.id}`)
  const entry = entries(page).filter({ hasText: 'Went over the floor plan' })
  await entry.hover()
  await entry.getByRole('button', { name: 'Edit this call' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit activity' })
  await expect(dialog.getByLabel('Description')).toHaveValue('Went over the floor plan')
  await dialog.getByRole('radio', { name: 'Email' }).click()
  await dialog.getByLabel('Description').fill('Sent the floor plan')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Activity updated')).toBeVisible()
  const edited = entries(page).filter({ hasText: 'Sent the floor plan' })
  await expect(edited).toHaveCount(1)

  await edited.hover()
  await edited.getByRole('button', { name: 'Delete this email' }).click()
  const confirm = page.getByRole('alertdialog')
  await expect(confirm).toContainText('Delete this email?')
  await expect(confirm).toContainText("This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Email deleted')).toBeVisible()
  await expect(entries(page).filter({ hasText: 'Sent the floor plan' })).toHaveCount(0)
})

test('a time in the future is refused with its message', async ({ page, request }) => {
  const sarah = await contactNamed(request, 'Sarah Chen')
  await page.goto(`/contacts/${sarah.id}`)
  const form = logForm(page)
  await expect(entries(page).first()).toBeVisible()
  const before = await entries(page).count()
  await form.getByLabel('Description').fill('Not yet')
  await chooseDate(page, form.getByLabel('Happened'), '2026-12-16')
  await form.getByRole('button', { name: 'Log activity' }).click()
  await expect(form.getByText("The time can't be in the future")).toBeVisible()
  expect(await entries(page).count()).toBe(before)
})

test('a stage change on the board shows on the deal, its contact and its organization', async ({ page, request }) => {
  const deal = await dealNamed(request, 'Fleet tablets, 85 units')
  await page.goto('/pipeline')
  const card = (stage: string) => page.getByRole('region', { name: stage, exact: true }).getByRole('button', { name: /^Fleet tablets, 85 units, \$/ })
  const target = page.getByRole('region', { name: 'Negotiation', exact: true }).locator('[data-deal-id]').nth(1)
  const saved = page.waitForResponse((r) => r.url().includes('/move'))
  await dragTo(page, card('Proposal'), target)
  await saved
  await expect(card('Negotiation')).toBeVisible()

  await page.goto(`/deals/${deal.id}`)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Negotiation')
  await page.goto(`/contacts/${deal.main_contact_id}`)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Negotiation')
  await expect(entries(page).first()).toContainText('on Fleet tablets, 85 units')
  await page.goto(`/organizations/${deal.organization_id}`)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Negotiation')
  await expect(entries(page).first()).toContainText('on Fleet tablets, 85 units')
})

test('a note logged just after a stage change shows above it, and stays there after an edit', async ({ page, request }) => {
  const deal = await dealNamed(request, 'Fleet tablets, 85 units')
  await apiSend(request, 'POST', `/deals/${deal.id}/move`, { stage: 'won', index: 0 })
  await page.goto(`/deals/${deal.id}`)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Won')

  // Within the same minute as the move: Happened shows minutes only, but the note is still the newer.
  const form = logForm(page)
  await form.getByLabel('Description').fill('Signed the contract')
  await form.getByRole('button', { name: 'Log activity' }).click()
  await expect(page.getByText('Activity logged')).toBeVisible()
  await expect(entries(page).nth(0)).toContainText('Signed the contract')
  await expect(entries(page).nth(1)).toContainText('Moved from Proposal to Won')

  // Editing it without touching Happened keeps its time, so it keeps its place.
  const note = entries(page).filter({ hasText: 'Signed the contract' })
  await note.hover()
  await note.getByRole('button', { name: 'Edit this note' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit activity' })
  await dialog.getByLabel('Description').fill('Signed the contract for all 85 units')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Activity updated')).toBeVisible()
  await page.reload()
  await expect(entries(page).nth(0)).toContainText('Signed the contract for all 85 units')
  await expect(entries(page).nth(1)).toContainText('Moved from Proposal to Won')
})

test('"Show more" loads the older entries, 50 at a time', async ({ page, request }) => {
  const sam = await contactNamed(request, 'Sam Whitaker')
  const start = Date.parse('2026-11-01T09:00:00Z')
  for (let i = 1; i <= 55; i++) {
    const when = new Date(start + i * 3_600_000).toISOString()
    await apiSend(request, 'POST', '/activities', { type: 'note', contact_id: sam.id, description: `Check-in ${i} of 55`, occurred_at: when })
  }
  // Every entry in their timeline, counted through the API page by page.
  let total = 0
  for (let offset = 0; ; offset += 50) {
    const page = await apiGet<{ entries: unknown[]; has_more: boolean }>(request, `/contacts/${sam.id}/timeline?limit=50&offset=${offset}`)
    total += page.entries.length
    if (!page.has_more) break
  }
  expect(total).toBeGreaterThan(55)

  await page.goto(`/contacts/${sam.id}`)
  await expect(entries(page)).toHaveCount(50)
  // The oldest entry is past the first 50.
  await expect(entries(page).filter({ hasText: 'Check-in 1 of 55' })).toHaveCount(0)
  await timeline(page).getByRole('button', { name: 'Show more' }).click()
  await expect(entries(page)).toHaveCount(Math.min(total, 100))
  await expect(entries(page).filter({ hasText: 'Check-in 1 of 55' })).toHaveCount(1)
  if (total <= 100) await expect(timeline(page).getByRole('button', { name: 'Show more' })).toHaveCount(0)
})
