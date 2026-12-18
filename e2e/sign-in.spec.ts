import type { Page } from '@playwright/test'
import { MAYA, PASSWORD, SAM } from './constants'
import { allowConsoleMessage, apiGet, expect, fillInSignIn, signIn, signInButton, test } from './fixtures'

// Signing in through the stand-in for Supabase Auth (docs/specs/sign-in.md), with nobody signed in first.
test.use({ signedInAs: null })

const signInHeading = (page: Page) => page.getByRole('heading', { name: 'Sign in' })

test('signed out, every address shows only the sign-in screen, and asks the API for nothing', async ({ page, request }) => {
  const sarah = (await apiGet<{ id: number; name: string }[]>(request, '/contacts')).find((c) => c.name === 'Sarah Chen')!
  const apiCalls: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) apiCalls.push(req.url())
  })
  for (const address of ['/', '/organizations', '/contacts', `/contacts/${sarah.id}`, '/deals', '/pipeline', '/deals/99999']) {
    await page.goto(address)
    await expect(signInHeading(page)).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
    await expect(page.getByText('To get an account, ask the person who looks after Accountable for your team.')).toBeVisible()
  }
  expect(apiCalls).toEqual([])
})

test('signing in opens the address that was asked for, and the session is kept after a reload', async ({ page, request }) => {
  const sarah = (await apiGet<{ id: number; name: string }[]>(request, '/contacts')).find((c) => c.name === 'Sarah Chen')!
  await page.goto(`/contacts/${sarah.id}`)
  await fillInSignIn(page, MAYA.email, PASSWORD)
  await expect(page.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/contacts/${sarah.id}`)

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeVisible()
  await expect(signInHeading(page)).toHaveCount(0)
})

test('Enter signs in from the password field', async ({ page }) => {
  await page.goto('/pipeline')
  await page.getByLabel('Email').fill(MAYA.email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByLabel('Password').press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
})

test('a wrong password, or someone who has no account, gets one message and stays signed out', async ({ page }) => {
  // Chrome itself logs the sign-in service's 400 for a wrong password; the page can't stop that.
  allowConsoleMessage(page, /Failed to load resource: the server responded with a status of 400 \(Bad Request\)/)
  await page.goto('/')
  for (const [email, password] of [
    [MAYA.email, 'not-the-password'],
    ['nobody@accountable.example', PASSWORD],
  ]) {
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(password)
    await signInButton(page).click()
    await expect(page.getByRole('alert')).toHaveText('The email address or password is wrong.')
    await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
  }
})

test('empty fields and a bad email address are caught before anything is sent', async ({ page }) => {
  await page.goto('/')
  await signInButton(page).click()
  await expect(page.getByText('Enter your email address')).toBeVisible()
  await expect(page.getByText('Enter your password')).toBeVisible()
  await page.getByLabel('Email').fill('maya.accountable')
  await signInButton(page).click()
  await expect(page.getByText('Enter a valid email address')).toBeVisible()
})

test('Sign out, in your menu, shows the sign-in screen, and the app asks the API for nothing more', async ({ page }) => {
  await signIn(page, MAYA)
  await page.goto('/pipeline')
  await expect(page.getByRole('heading', { level: 1, name: 'Pipeline' })).toBeVisible()
  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(signInHeading(page)).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
  await expect(page.getByText('Your session has ended. Sign in again.')).toHaveCount(0)

  // Still signed out after a reload, and on any address.
  const apiCalls: string[] = []
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.startsWith('/api/')) apiCalls.push(req.url())
  })
  await page.reload()
  await expect(signInHeading(page)).toBeVisible()
  await page.goto('/deals')
  await expect(signInHeading(page)).toBeVisible()
  expect(apiCalls).toEqual([])
})

test('signing out in one tab shows the sign-in screen in the other tabs too', async ({ page }) => {
  await signIn(page, MAYA)
  const other = await page.context().newPage()
  await other.goto('/organizations')
  await expect(other.getByRole('heading', { level: 1, name: 'Organizations' })).toBeVisible()

  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(signInHeading(page)).toBeVisible()
  await expect(signInHeading(other)).toBeVisible()
  await expect(other.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
})

test('after signing out, someone else can sign in in the same browser and is shown as themselves', async ({ page }) => {
  await signIn(page, MAYA)
  await page.getByRole('banner').getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await fillInSignIn(page, SAM.email, PASSWORD)
  const menuButton = page.getByRole('banner').getByRole('button', { name: 'Your menu' })
  await expect(menuButton).toHaveText('SP')
  await menuButton.click()
  await expect(page.getByRole('menu', { name: 'Your menu' })).toContainText('Sam Patel')
  await expect(page.getByRole('menu', { name: 'Your menu' })).toContainText(SAM.email)
})
