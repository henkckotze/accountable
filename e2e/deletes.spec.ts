import { apiGet, apiSend, expect, test } from './fixtures'

type Ref = { id: number; name: string }
type Org = Ref & { contacts: Ref[]; deals: Ref[] }
type Contact = Ref & { organization: Ref | null }
type Deal = Ref & { organization: Ref | null; main_contact: Ref }

test('deleting an organization keeps its contacts and deals, with no organization', async ({ page, request }) => {
  const list = await apiGet<Ref[]>(request, '/organizations')
  const org = await apiGet<Org>(request, `/organizations/${list.find((o) => o.name === 'Harbourline Freight')!.id}`)

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'Delete Harbourline Freight' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(
    `Delete Harbourline Freight?Its ${org.contacts.length} contacts and ${org.deals.length} deals will be kept, with no organization. This can't be undone.`,
  )
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Organization deleted')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Harbourline Freight' })).toHaveCount(0)

  await page.goto('/contacts')
  await page.getByRole('searchbox').fill(org.contacts[0].name)
  const row = page.getByRole('row', { name: new RegExp(org.contacts[0].name) })
  await expect(row).toBeVisible()
  await expect(row.locator('td').nth(1)).toHaveText('')
  const deals = await apiGet<Deal[]>(request, '/deals')
  for (const deal of org.deals) expect(deals.find((d) => d.id === deal.id)!.organization).toBeNull()
})

test('a main contact can only be deleted once their deals have another main contact', async ({ page, request }) => {
  const contacts = await apiGet<Contact[]>(request, '/contacts')
  const sarah = contacts.find((c) => c.name === 'Sarah Chen')!
  const dev = contacts.find((c) => c.name === 'Dev Sharma')!
  const theirDeals = (await apiGet<Deal[]>(request, '/deals')).filter((d) => d.main_contact.id === sarah.id)
  expect(theirDeals.length).toBeGreaterThan(0)
  await apiSend(request, 'POST', '/activities', { type: 'note', description: 'Prefers calls in the morning', contact_id: sarah.id })

  await page.goto(`/contacts/${sarah.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(
    'Sarah Chen is the main contact on these deals.Give each one another main contact before deleting this contact.',
  )
  for (const deal of theirDeals) await expect(dialog.getByRole('link', { name: deal.name })).toHaveAttribute('href', `/deals/${deal.id}`)
  await expect(dialog.getByRole('button')).toHaveText(['Close'])
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()

  // Give each deal another main contact, then the delete works and her activities go with her.
  for (const deal of theirDeals) await apiSend(request, 'PATCH', `/deals/${deal.id}`, { main_contact_id: dev.id })
  await page.reload()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog).toContainText(/Delete Sarah Chen\?The \d+ activit(y|ies) logged on this contact will be deleted too\. This can't be undone\./)
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/contacts$/)
  await expect(page.getByText('Contact deleted')).toBeVisible()
  const response = await request.get(`http://127.0.0.1:8100/api/contacts/${sarah.id}/timeline`)
  expect(response.status()).toBe(404)
})

test('deleting a deal counts its activities, and from its page goes back to the list', async ({ page, request }) => {
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Brightline renewal')!
  const impact = await apiGet<{ activities: number }>(request, `/deals/${deal.id}/delete-impact`)
  expect(impact.activities).toBeGreaterThan(1)

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(
    `Delete Brightline renewal?The ${impact.activities} activities logged on this deal will be deleted too. This can't be undone.`,
  )
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL(/\/deals$/)
  await expect(page.getByText('Deal deleted')).toBeVisible()
  await page.getByRole('searchbox').fill('Brightline renewal')
  await expect(page.getByText("No deals match 'Brightline renewal'")).toBeVisible()
})

test('a record with no activities: the dialog leaves that sentence out', async ({ page, request }) => {
  const contact = await apiSend<Contact>(request, 'POST', '/contacts', { name: 'Quentin Hale' })
  await page.goto('/contacts')
  await page.getByRole('searchbox').fill('Quentin')
  await page.getByRole('button', { name: 'Delete Quentin Hale' }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText("Delete Quentin Hale?This can't be undone.")
  await expect(dialog).not.toContainText('activit')
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText("No contacts match 'Quentin'")).toBeVisible()
  expect((await request.get(`http://127.0.0.1:8100/api/contacts/${contact.id}`)).status()).toBe(404)

  await page.goto('/organizations')
  const org = await apiSend<Ref>(request, 'POST', '/organizations', { name: 'Empty Holdings' })
  await page.reload()
  await page.getByRole('button', { name: 'Delete Empty Holdings' }).click()
  await expect(dialog).toContainText("Delete Empty Holdings?This can't be undone.")
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Organization deleted')).toBeVisible()
  expect((await request.get(`http://127.0.0.1:8100/api/organizations/${org.id}`)).status()).toBe(404)
})
