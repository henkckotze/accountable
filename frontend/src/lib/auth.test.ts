// Signing in through Supabase's own client, given the answers Supabase Auth (and the backend's stand-in
// for it) gives. If a new version of the client read those answers differently, these would fail.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accessToken, authUrl, onSessionChange, signIn, signOut, STORAGE_KEY, type SessionState } from './auth'

const AUTH = 'http://localhost:3000/stand-in-auth/auth/v1'
const API_VERSION = { 'x-supabase-api-version': '2024-01-01' }

function answer(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

/** A session as Supabase Auth sends it after a sign-in. */
function supabaseSession(token: string) {
  const now = Math.floor(Date.now() / 1000)
  return {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: now + 3600,
    refresh_token: 'refresh-1',
    user: { id: 'user-1', aud: 'authenticated', role: 'authenticated', email: 'sam@accountable.example' },
  }
}

type Sent = { url: string; init: RequestInit }

function stubAuth(answerWith: () => Response | Promise<Response>): Sent[] {
  const sent: Sent[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    sent.push({ url, init })
    return answerWith()
  })
  return sent
}

describe('the address of Supabase Auth', () => {
  it("is read against the page's own address when it starts with /", () => {
    expect(authUrl('/stand-in-auth', 'http://127.0.0.1:5180')).toBe('http://127.0.0.1:5180/stand-in-auth/auth/v1')
  })

  it("is the project's address otherwise, with or without a slash at the end", () => {
    expect(authUrl('https://abcd.supabase.co', 'http://x')).toBe('https://abcd.supabase.co/auth/v1')
    expect(authUrl('https://abcd.supabase.co/', 'http://x')).toBe('https://abcd.supabase.co/auth/v1')
  })
})

describe('signing in', () => {
  beforeEach(() => localStorage.removeItem(STORAGE_KEY))
  afterEach(() => vi.unstubAllGlobals())

  it('sends the email address and password with the publishable key, and keeps the session', async () => {
    const sent = stubAuth(() => answer(200, supabaseSession('token-for-sam')))
    expect(await signIn('sam@accountable.example', 'stand-in')).toBeNull()
    expect(sent[0].url).toBe(`${AUTH}/token?grant_type=password`)
    expect(sent[0].init.method).toBe('POST')
    expect(sent[0].init.headers).toMatchObject({ apikey: 'stand-in-key' })
    expect(JSON.parse(String(sent[0].init.body))).toMatchObject({
      email: 'sam@accountable.example',
      password: 'stand-in',
    })
    expect(await accessToken()).toBe('token-for-sam')
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).access_token).toBe('token-for-sam')
  })

  it('a wrong password is "wrong"', async () => {
    stubAuth(() => answer(400, { code: 'invalid_credentials', message: 'Invalid login credentials' }, API_VERSION))
    expect(await signIn('sam@accountable.example', 'nope')).toBe('wrong')
    expect(await accessToken()).toBeNull()
  })

  it('too many attempts is "too-many"', async () => {
    stubAuth(() => answer(429, { code: 'over_request_rate_limit', message: 'Request rate limit reached' }, API_VERSION))
    expect(await signIn('sam@accountable.example', 'stand-in')).toBe('too-many')
  })

  it('no connection, or Supabase failing, is "offline"', async () => {
    stubAuth(() => Promise.reject(new TypeError('Failed to fetch')))
    expect(await signIn('sam@accountable.example', 'stand-in')).toBe('offline')
    stubAuth(() => answer(503, { message: 'Service unavailable' }))
    expect(await signIn('sam@accountable.example', 'stand-in')).toBe('offline')
  })
})

describe('the session', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is reported as it is, then after each change', async () => {
    const sent = stubAuth(() => answer(204))
    const states: SessionState[] = []
    const stop = onSessionChange((state) => states.push(state))
    await vi.waitFor(() => expect(states).toEqual([{ signedIn: true, ended: false }]))

    await signOut()
    await vi.waitFor(() => expect(states.at(-1)).toEqual({ signedIn: false, ended: false }))
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(sent.map(({ url }) => url)).toEqual([`${AUTH}/logout?scope=local`])

    stubAuth(() => answer(200, supabaseSession('token-again')))
    await signIn('maya@accountable.example', 'stand-in')
    await vi.waitFor(() => expect(states.at(-1)).toEqual({ signedIn: true, ended: false }))
    stop()
  })

  it('signing out works without a connection, because this browser forgets the session first', async () => {
    stubAuth(() => Promise.reject(new TypeError('Failed to fetch')))
    await signOut()
    expect(await accessToken()).toBeNull()
  })
})
