import { apiGet, apiSend, columnTexts, expect, expectSorted, expectTimeline, rangeLine, test } from './fixtures'

type Org = { id: number; name: string; website: string | null }

test('add an organization, find it, sort, page, edit, and keep it after a reload', async ({ page, request }) => {
  await page.goto('/organizations')
  await expect(rangeLine(page)).toHaveText('1–24 of 24')

  // Add: the website gets https:// and shows without it.
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  await dialog.getByLabel('Name').fill('Zephyr Analytics')
  await dialog.getByLabel('Website').fill('zephyr-analytics.example')
  await dialog.getByLabel('Industry').fill('Software')
  await dialog.getByLabel('Notes').fill('Met at the trade show.')
  await dialog.getByRole('button', { name: 'Add organization' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Organization added')).toBeVisible()
  const saved = (await apiGet<Org[]>(request, '/organizations')).find((o) => o.name === 'Zephyr Analytics')!
  expect(saved.website).toBe('https://zephyr-analytics.example')

  // Find it by searching any part of a searched field, in any case.
  await page.getByRole('searchbox', { name: 'Search organizations' }).fill('ZEPHYR-ANA')
  await expect(page.locator('main tbody tr')).toHaveCount(1)
  const row = page.getByRole('row', { name: /Zephyr Analytics/ })
  await expect(row.getByRole('link', { name: 'zephyr-analytics.example' })).toHaveAttribute('href', 'https://zephyr-analytics.example')
  await page.getByRole('searchbox').fill('acme')
  await expect(page.getByText("No organizations match 'acme'")).toBeVisible()
  await page.getByRole('searchbox').fill('')

  // Sort by each column, both ways.
  const columns = [
    ['Name', 'text'],
    ['Industry', 'text'],
    ['Website', 'text'],
    ['Contacts', 'number'],
    ['Open deals', 'number'],
    ['Open value', 'number'],
  ] as const
  for (const [index, [name, kind]] of columns.entries()) {
    const heading = page.getByRole('columnheader', { name })
    await heading.getByRole('button').click()
    if (name === 'Name') {
      // A to Z is the default, so the first click gives Z to A.
      await expect(heading).toHaveAttribute('aria-sort', 'descending')
      await heading.getByRole('button').click()
    }
    await expect(heading).toHaveAttribute('aria-sort', 'ascending')
    expectSorted(await columnTexts(page, index), kind, false)
    await heading.getByRole('button').click()
    await expect(heading).toHaveAttribute('aria-sort', 'descending')
    expectSorted(await columnTexts(page, index), kind, true)
  }

  // A 26th organization gives a second page.
  await apiSend(request, 'POST', '/organizations', { name: 'Zulu Freight' })
  await page.reload()
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click()
  await expect(rangeLine(page)).toHaveText('1–25 of 26')
  await page.getByRole('button', { name: 'Page 2' }).click()
  await expect(rangeLine(page)).toHaveText('26–26 of 26')
  await expect(page.locator('main tbody tr')).toHaveText([/Zulu Freight/])

  // Edit it, then reload.
  await page.getByRole('searchbox').fill('zephyr')
  await page.getByRole('button', { name: 'Edit Zephyr Analytics' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit organization' })
  await expect(edit.getByLabel('Website')).toHaveValue('https://zephyr-analytics.example')
  await edit.getByLabel('Name').fill('Zephyr Data')
  await edit.getByLabel('Industry').fill('Data services')
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Organization updated')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('searchbox')).toHaveValue('zephyr')
  await expect(page.getByRole('row', { name: /Zephyr Data/ })).toContainText('Data services')
})

test('back and reload keep the search, sort and page', async ({ page, request }) => {
  await apiSend(request, 'POST', '/organizations', { name: 'Aardvark Couriers' })
  await apiSend(request, 'POST', '/organizations', { name: 'Abacus Accounting' })
  await page.goto('/organizations')
  await page.getByRole('searchbox').fill('a')
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click() // A to Z is the default, so: Z to A
  await page.getByRole('button', { name: 'Page 2' }).click()
  const url = page.url()
  expect(new URL(url).searchParams.get('sort')).toBe('-name')
  expect(new URL(url).searchParams.get('page')).toBe('2')
  const firstOnPage2 = (await columnTexts(page, 0))[0]

  await page.locator('main tbody tr').first().getByRole('link').first().click()
  await expect(page).toHaveURL(/\/organizations\/\d+$/)
  await page.goBack()
  await expect(page).toHaveURL(url)
  await expect(page.getByRole('searchbox')).toHaveValue('a')
  expect((await columnTexts(page, 0))[0]).toBe(firstOnPage2)

  await page.reload()
  await expect(page.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
  expect((await columnTexts(page, 0))[0]).toBe(firstOnPage2)
})

test("an organization's page shows its contacts, deals, figures and timeline, and Add contact fills it in", async ({ page, request }) => {
  type Detail = Org & { contacts: { name: string }[]; deals: { name: string }[]; open_value: number; expected_revenue: number; revenue_won: number }
  const list = await apiGet<Org[]>(request, '/organizations')
  const org = list.find((o) => o.name === 'Brightline Logistics')!
  const detail = await apiGet<Detail>(request, `/organizations/${org.id}`)

  await page.goto('/organizations')
  await page.getByRole('link', { name: 'Brightline Logistics' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'brightlinelogistics.example', exact: true })).toHaveAttribute('href', 'https://brightlinelogistics.example')

  const contacts = page.getByRole('region', { name: /Contacts/ })
  for (const contact of detail.contacts) await expect(contacts.getByRole('link', { name: contact.name })).toBeVisible()
  const deals = page.getByRole('region', { name: /Deals/ })
  for (const deal of detail.deals) await expect(deals.getByRole('link', { name: deal.name })).toBeVisible()

  const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
  const figure = (label: string) => page.locator('dl > div').filter({ hasText: label }).locator('dd')
  await expect(figure('Open value')).toHaveText(money(detail.open_value))
  await expect(figure('Expected revenue')).toHaveText(money(detail.expected_revenue))
  await expect(figure('Revenue won (all time)')).toHaveText(money(detail.revenue_won))

  // The timeline runs across its contacts and deals, and has no Log activity.
  await expectTimeline(page, request, 'organizations', org.id)
  await expect(page.getByRole('form', { name: 'Log activity' })).toHaveCount(0)

  await contacts.getByRole('button', { name: 'Add contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'New contact' })
  await expect(dialog.getByRole('combobox', { name: 'Organization' })).toHaveText('Brightline Logistics')
  await dialog.getByLabel('Name').fill('Nina Patel')
  await dialog.getByRole('button', { name: 'Add contact' }).click()
  await expect(contacts.getByRole('link', { name: 'Nina Patel' })).toBeVisible()
})

test('typing quickly in the search box keeps every character', async ({ page }) => {
  await page.goto('/contacts')
  const search = page.getByRole('searchbox', { name: 'Search contacts' })
  await search.pressSequentially('brightlinelogistics.example', { delay: 0 })
  await expect(search).toHaveValue('brightlinelogistics.example')
  await expect(page).toHaveURL(/q=brightlinelogistics\.example/)
})
