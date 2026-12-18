import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '@/lib/auth'
import { SignInScreen } from './SignInScreen'

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'x-supabase-api-version': '2024-01-01' },
  })
}

function stubAuth(answerWith: () => Response | Promise<Response>) {
  const fetch = vi.fn(async () => answerWith())
  vi.stubGlobal('fetch', fetch)
  return fetch
}

async function fillIn(email: string, password: string) {
  if (email) await userEvent.type(screen.getByLabelText('Email'), email)
  if (password) await userEvent.type(screen.getByLabelText('Password'), password)
}

const signInButton = () => screen.getByRole('button', { name: /Sign/ })

describe('SignInScreen', () => {
  beforeEach(() => localStorage.removeItem(STORAGE_KEY))
  afterEach(() => vi.unstubAllGlobals())

  it('has the title, the two fields, the button and how to get an account', () => {
    render(<SignInScreen />)
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username')
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
    expect(signInButton()).toHaveTextContent('Sign in')
    expect(
      screen.getByText('To get an account, ask the person who looks after Accountable for your team.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('asks for the email address and password when they are left empty', async () => {
    const fetch = stubAuth(() => answer(200, {}))
    render(<SignInScreen />)
    await userEvent.click(signInButton())
    expect(await screen.findByText('Enter your email address')).toBeInTheDocument()
    expect(screen.getByText('Enter your password')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('asks for a valid email address', async () => {
    stubAuth(() => answer(200, {}))
    render(<SignInScreen />)
    await fillIn('maya.accountable', 'stand-in')
    await userEvent.click(signInButton())
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
  })

  it.each([
    ['a wrong password', () => answer(400, { code: 'invalid_credentials', message: 'Invalid login credentials' })],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['too many attempts', () => answer(429, { code: 'over_request_rate_limit', message: 'Rate limit' })],
  ])('says what went wrong after %s', async (problem, reply) => {
    const message = {
      'a wrong password': 'The email address or password is wrong.',
      'no connection': "Couldn't reach the sign-in service. Check your internet connection and try again.",
      'too many attempts': 'Too many attempts. Wait a minute and try again.',
    }[problem]
    stubAuth(reply)
    render(<SignInScreen />)
    await fillIn('maya@accountable.example', 'stand-in')
    await userEvent.click(signInButton())
    expect(await screen.findByRole('alert')).toHaveTextContent(message!)
  })

  it('Enter signs in, and the button reads "Signing in" and is off while it waits', async () => {
    let reply!: (response: Response) => void
    const fetch = stubAuth(() => new Promise<Response>((resolve) => (reply = resolve)))
    render(<SignInScreen />)
    await fillIn('maya@accountable.example', 'stand-in{Enter}')
    expect(await screen.findByRole('button', { name: 'Signing in' })).toBeDisabled()
    await userEvent.click(signInButton())
    expect(fetch).toHaveBeenCalledTimes(1)
    reply(answer(400, { code: 'invalid_credentials', message: 'Invalid login credentials' }))
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeEnabled()
  })

  it('shows a notice above the fields', () => {
    render(<SignInScreen notice="Your session has ended. Sign in again." />)
    expect(screen.getByRole('status')).toHaveTextContent('Your session has ended. Sign in again.')
  })
})
