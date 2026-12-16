import { apiGet, columnTexts, expect, expectSorted, pick, rangeLine, test } from './fixtures'

type Deal = {
  id: number
  name: string
  stage: string
  probability: number
  close_date: string
  position: number
  main_contact: { id: number; name: string }
}
type Contact = { id: number; name: string; status: string }

test('add a deal: the main contact fills in the organization, the stage fills in the probability', async ({ page, request }) => {
  await page.goto('/deals')
  await expect(rangeLine(page)).toHaveText('1–25 of 75')
  await page.getByRole('button', { name: 'New deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await expect(dialog.getByLabel('Close date')).toHaveText('14 Jan 2027') // 30 days ahead
  await dialog.getByLabel('Name').fill('Warehouse handhelds')
  await pick(page, 'Main contact', 'marcus', /Marcus Webb/)
  await expect(dialog.getByRole('combobox', { name: 'Organization' })).toHaveText('Northgate Logistics')
  await dialog.getByRole('radio', { name: 'Proposal' }).click()
  await expect(dialog.getByLabel('Probability')).toHaveValue('50')
  await dialog.getByLabel('Value').fill('24,500')
  await dialog.getByRole('button', { name: 'Add deal' }).click()
  await expect(page.getByText('Deal added')).toBeVisible()

  const deals = await apiGet<Deal[]>(request, '/deals')
  const added = deals.find((d) => d.name === 'Warehouse handhelds')!
  expect(added).toMatchObject({ stage: 'proposal', probability: 50, close_date: '2027-01-14', position: 0 })

  await page.reload()
  await page.getByRole('searchbox').fill('warehouse hand')
  const row = page.getByRole('row', { name: /Warehouse handhelds/ })
  await expect(row).toContainText('Northgate Logistics')
  await expect(row).toContainText('Marcus Webb')
  await expect(row).toContainText('$24,500')
  await expect(row).toContainText('$12,250')
})

test('search by stage name, sort by value and close date, and late rows', async ({ page }) => {
  await page.goto('/deals')
  // Close date, latest first, is the default.
  await expect(page.getByRole('columnheader', { name: 'Close date' })).toHaveAttribute('aria-sort', 'descending')
  expectSorted(await columnTexts(page, 7), 'date', true)

  await page.getByRole('searchbox').fill('negotiation')
  await expect(rangeLine(page)).toHaveText('1–6 of 6')
  expect(new Set(await columnTexts(page, 3))).toEqual(new Set(['Negotiation']))

  // Late deals: their date is in the alert colour with "Late" beside it.
  const late = page.locator('main tbody tr').filter({ hasText: 'Late' })
  await expect(late).toHaveCount(2)
  const lateDate = late.first().locator('td').nth(7).locator('span span').first()
  await expect(lateDate).toHaveCSS('color', 'rgb(200, 38, 79)')

  await page.getByRole('searchbox').fill('')
  const value = page.getByRole('columnheader', { name: 'Value', exact: true })
  await value.getByRole('button').click()
  await expect(value).toHaveAttribute('aria-sort', 'ascending')
  expectSorted(await columnTexts(page, 4), 'number', false)
  await value.getByRole('button').click()
  await expect(value).toHaveAttribute('aria-sort', 'descending')
  expectSorted(await columnTexts(page, 4), 'number', true)
  await expect(page.locator('main tbody tr').first()).toContainText('$150,000')

  const close = page.getByRole('columnheader', { name: 'Close date' })
  await close.getByRole('button').click()
  await expect(close).toHaveAttribute('aria-sort', 'ascending')
  expectSorted(await columnTexts(page, 7), 'date', false)
})

test('changing the stage in the edit form: probability, top of the new column, Won rules', async ({ page, request }) => {
  const deals = await apiGet<Deal[]>(request, '/deals')
  const deal = deals.find((d) => d.name === 'Managed backup service')! // Kenji Mori, a lead
  const contactBefore = await apiGet<Contact>(request, `/contacts/${deal.main_contact.id}`)
  expect(contactBefore.status).not.toBe('customer')

  await page.goto(`/deals/${deal.id}`)
  await expect(page.locator('ol[aria-label="Stage"] [aria-current="step"]')).toHaveText('New')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit deal' })
  await dialog.getByRole('radio', { name: 'Negotiation' }).click()
  await expect(dialog.getByLabel('Probability')).toHaveValue('75')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Deal updated')).toBeVisible()
  await expect(page.locator('ol[aria-label="Stage"] [aria-current="step"]')).toHaveText('Negotiation')
  const moved = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.id === deal.id)!
  expect(moved).toMatchObject({ stage: 'negotiation', probability: 75, position: 0 })

  // Won in the form sets today's date and makes the contact a customer.
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await dialog.getByRole('radio', { name: 'Won' }).click()
  await expect(dialog.getByLabel('Close date')).toHaveText('15 Dec 2026')
  await expect(dialog.getByLabel('Probability')).toHaveValue('100')
  await dialog.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Deal updated')).toBeVisible()

  const figure = (label: string) => page.locator('dl > div').filter({ hasText: label }).locator('dd')
  await expect(figure('Probability')).toHaveText('100%')
  await expect(figure('Close date')).toHaveText('15 Dec 2026')
  await expect(figure('Value')).toHaveText('$14,400')
  await expect(figure('Expected revenue')).toHaveText('$14,400')
  expect((await apiGet<Contact>(request, `/contacts/${deal.main_contact.id}`)).status).toBe('customer')

  await page.reload()
  await expect(page.locator('ol[aria-label="Stage"] [aria-current="step"]')).toHaveText('Won')
  await expect(figure('Close date')).toHaveText('15 Dec 2026')
})

test("a late deal's page says Late", async ({ page, request }) => {
  const deal = (await apiGet<Deal[]>(request, '/deals')).find((d) => d.name === 'Site office network')!
  await page.goto(`/deals/${deal.id}`)
  await expect(page.locator('main h1 ~ span', { hasText: 'Late' }).first()).toBeVisible()
  await expect(page.locator('dl > div').filter({ hasText: 'Close date' })).toContainText('Late')
})
