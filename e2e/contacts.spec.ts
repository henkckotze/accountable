import { apiGet, columnTexts, expect, expectSorted, expectTimeline, nextFrames, pick, rangeLine, test } from './fixtures'

type Contact = { id: number; name: string; email: string | null; status: string; organization: { id: number; name: string } | null }

test('the status filter shows the right counts and rows, and New contact uses it', async ({ page }) => {
  await page.goto('/contacts')
  const filter = page.getByRole('group', { name: 'Status' })
  await expect(filter.getByRole('button')).toHaveText(['All90', 'Leads40', 'Qualified22', 'Customers28'])

  await filter.getByRole('button', { name: /Customers/ }).click()
  await expect(rangeLine(page)).toHaveText('1–25 of 28')
  expect(new Set(await columnTexts(page, 5))).toEqual(new Set(['Customer']))
  await filter.getByRole('button', { name: /Qualified/ }).click()
  await expect(rangeLine(page)).toHaveText('1–22 of 22')

  await filter.getByRole('button', { name: /Leads/ }).click()
  await expect(rangeLine(page)).toHaveText('1–25 of 40')
  expect(new URL(page.url()).searchParams.get('status')).toBe('lead')
  await page.getByRole('button', { name: 'New contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'New contact' })
  await expect(dialog.getByRole('radio', { name: 'Lead' })).toHaveAttribute('aria-checked', 'true')
  await dialog.getByLabel('Name').fill('Orla Byrne')
  await dialog.getByRole('button', { name: 'Add contact' }).click()
  await expect(page.getByText('Contact added')).toBeVisible()
  await expect(filter.getByRole('button', { name: /Leads/ })).toHaveText('Leads41')
  await page.getByRole('searchbox').fill('orla')
  await expect(page.getByRole('row', { name: /Orla Byrne/ })).toContainText('Lead')
})

test('add a contact, search by email and organization, sort, page, edit, and reload', async ({ page }) => {
  await page.goto('/contacts')
  await expect(rangeLine(page)).toHaveText('1–25 of 90')

  await page.getByRole('button', { name: 'New contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'New contact' })
  await dialog.getByLabel('Name').fill('Tomas Reyes')
  await dialog.getByLabel('Email').fill('not-an-email')
  await dialog.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog.getByText('Enter a valid email address')).toBeVisible()
  await dialog.getByLabel('Email').fill('tomas.reyes@quillsoft.example')
  await dialog.getByLabel('Phone').fill('(415) 555-0142')
  await dialog.getByLabel('Job title').fill('Support lead')
  await pick(page, 'Organization', 'quill', /Quillsoft/)
  await dialog.getByRole('radio', { name: 'Qualified' }).click()
  await dialog.getByRole('button', { name: 'Add contact' }).click()
  await expect(dialog).toBeHidden()

  const search = page.getByRole('searchbox', { name: 'Search contacts' })
  await search.fill('TOMAS.REYES@')
  await expect(page.locator('main tbody tr')).toHaveCount(1)
  await expect(page.getByRole('row', { name: /Tomas Reyes/ })).toContainText('Quillsoft')
  await search.fill('quillsoft')
  await expect(page.getByRole('row', { name: /Tomas Reyes/ })).toBeVisible()
  await search.fill('')

  for (const [index, name] of [
    [0, 'Name'],
    [1, 'Organization'],
    [2, 'Job title'],
    [3, 'Email'],
  ] as const) {
    const heading = page.getByRole('columnheader', { name, exact: true })
    await heading.getByRole('button').click()
    if (name === 'Name') {
      // A to Z is the default, so the first click gives Z to A.
      await expect(heading).toHaveAttribute('aria-sort', 'descending')
      await heading.getByRole('button').click()
    }
    await expect(heading).toHaveAttribute('aria-sort', 'ascending')
    expectSorted(await columnTexts(page, index), 'text', false)
    await heading.getByRole('button').click()
    await expect(heading).toHaveAttribute('aria-sort', 'descending')
    expectSorted(await columnTexts(page, index), 'text', true)
  }

  await page.getByRole('button', { name: 'Page 4' }).click()
  await expect(rangeLine(page)).toHaveText('76–91 of 91')

  await search.fill('tomas')
  await page.getByRole('button', { name: 'Edit Tomas Reyes' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit contact' })
  await edit.getByLabel('Job title').fill('Head of support')
  await edit.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Contact updated')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('row', { name: /Tomas Reyes/ })).toContainText('Head of support')
  await expect(page.getByRole('row', { name: /Tomas Reyes/ })).toContainText('Qualified')
})

test("a contact's page shows their organization as a link, their deals and their timeline", async ({ page, request }) => {
  const contacts = await apiGet<Contact[]>(request, '/contacts')
  const sarah = contacts.find((c) => c.name === 'Sarah Chen')!
  const detail = await apiGet<Contact & { deals: { name: string }[] }>(request, `/contacts/${sarah.id}`)

  await page.goto(`/contacts/${sarah.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Brightline Logistics' })).toHaveAttribute('href', `/organizations/${sarah.organization!.id}`)
  await expect(page.getByRole('link', { name: sarah.email! })).toHaveAttribute('href', `mailto:${sarah.email}`)
  await expect(page.getByRole('link', { name: '(404) 555-0114' })).toHaveAttribute('href', 'tel:4045550114')
  const deals = page.getByRole('region', { name: /Deals/ })
  expect(detail.deals.length).toBeGreaterThan(0)
  for (const deal of detail.deals) await expect(deals.getByRole('link', { name: deal.name })).toBeVisible()
  await expectTimeline(page, request, 'contacts', sarah.id)

  await deals.getByRole('button', { name: 'Add deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await expect(dialog.getByRole('combobox', { name: 'Main contact' })).toHaveText('Sarah Chen')
  await expect(dialog.getByRole('combobox', { name: 'Organization' })).toHaveText('Brightline Logistics')
})

test('in the Contacts table, emails and phone numbers are links, and clicking one doesn\'t open the record', async ({ page }) => {
  await page.goto('/contacts?q=sarah.chen')
  const row = page.locator('main table tbody tr').filter({ hasText: 'Sarah Chen' })
  await expect(row.getByRole('link', { name: 'sarah.chen@brightlinelogistics.example' })).toHaveAttribute(
    'href',
    'mailto:sarah.chen@brightlinelogistics.example',
  )
  const phone = row.getByRole('link', { name: '(404) 555-0114' })
  await expect(phone).toHaveAttribute('href', 'tel:4045550114')
  // The row opens the record when clicked, but a link inside it is left to do its own job. The
  // browser's own handling of tel: is stopped first, since there's no phone app to hand it to.
  await page.evaluate(() =>
    document.addEventListener('click', (event) => {
      if ((event.target as Element).closest('a[href^="tel:"]')) event.preventDefault()
    }, true),
  )
  await phone.click()
  await nextFrames(page)
  await expect(page).toHaveURL(/\/contacts\?q=sarah\.chen$/)
})
