import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STAND_IN_TOKEN } from '@/test/session'
import {
  api,
  ApiError,
  alreadyShown,
  BlockedError,
  ConflictError,
  FieldErrors,
  ForbiddenError,
  NotFoundError,
  onRoleRefused,
  onServerTrouble,
  ROLE_REFUSED,
  serverIsUp,
  ServerDownError,
  SignedOutError,
} from './api'
import { onSessionChange, STORAGE_KEY, type SessionState } from './auth'
import { todayString } from './dates'

/** What every request sends besides its body: the session's token and today's date on this device. */
function signedIn(more: Record<string, string> = {}) {
  return { Authorization: `Bearer ${STAND_IN_TOKEN}`, 'X-Today': todayString(), ...more }
}

function answer(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Answers every request with `response`, and returns the stub to read what was sent. */
function stubFetch(response: () => Response | Promise<Response>) {
  const fetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => response())
  vi.stubGlobal('fetch', fetch)
  return fetch
}

/** The error a request rejected with. */
async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise
  } catch (error) {
    return error as ApiError
  }
  throw new Error('The request was expected to fail')
}

describe('api requests', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('reads from /api and returns the JSON answer', async () => {
    const fetch = stubFetch(() => answer(200, [{ id: 1, name: 'Acme' }]))
    await expect(api.get('/organizations')).resolves.toEqual([{ id: 1, name: 'Acme' }])
    expect(fetch).toHaveBeenCalledWith('/api/organizations', { method: 'GET', headers: signedIn(), body: undefined })
  })

  it('sends changes as JSON, with the method each change needs', async () => {
    const fetch = stubFetch(() => answer(200, {}))
    await api.post('/contacts', { name: 'Sarah Chen' })
    await api.patch('/contacts/3', { phone: null })
    await api.post('/deals/7/move')
    const json = signedIn({ 'Content-Type': 'application/json' })
    expect(fetch.mock.calls).toEqual([
      ['/api/contacts', { method: 'POST', headers: json, body: '{"name":"Sarah Chen"}' }],
      ['/api/contacts/3', { method: 'PATCH', headers: json, body: '{"phone":null}' }],
      // A POST with nothing to send still sends an empty object.
      ['/api/deals/7/move', { method: 'POST', headers: json, body: '{}' }],
    ])
  })

  it('a delete answered with no content resolves with nothing', async () => {
    const fetch = stubFetch(() => answer(204))
    await expect(api.delete('/deals/7')).resolves.toBeUndefined()
    expect(fetch).toHaveBeenCalledWith('/api/deals/7', { method: 'DELETE', headers: signedIn(), body: undefined })
  })

  it('field errors (422) carry the message for each field', async () => {
    stubFetch(() => answer(422, { errors: { name: 'Enter a name', email: 'Enter a valid email address' } }))
    const error = await failure(api.post('/contacts', {}))
    expect(error).toBeInstanceOf(FieldErrors)
    expect((error as FieldErrors).errors).toEqual({ name: 'Enter a name', email: 'Enter a valid email address' })
    expect(error.status).toBe(422)
    expect(error.message).toBe('Enter a name')
  })

  it('field errors with no messages ask the user to check the form', () => {
    expect(new FieldErrors({}).message).toBe('Check the form')
  })

  it('a 422 without field errors is a plain request error with its detail', async () => {
    stubFetch(() => answer(422, { detail: 'Body is not valid JSON' }))
    const error = await failure(api.post('/contacts', {}))
    expect(error).not.toBeInstanceOf(FieldErrors)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.message).toBe('Body is not valid JSON')
  })

  it('a missing record (404) is a NotFoundError', async () => {
    stubFetch(() => answer(404, { detail: 'Deal not found' }))
    const error = await failure(api.get('/deals/99'))
    expect(error).toBeInstanceOf(NotFoundError)
    expect(error.status).toBe(404)
    expect(error.message).toBe('Deal not found')
  })

  it('a 404 with no detail still reads "Not found"', async () => {
    stubFetch(() => answer(404, {}))
    expect((await failure(api.get('/deals/99'))).message).toBe('Not found')
  })

  it('a blocked delete (409) names the deals that block it', async () => {
    const deals = [{ id: 7, name: 'Brightline renewal' }]
    stubFetch(() => answer(409, { detail: 'Sarah Chen is the main contact on 1 deal', deals }))
    const error = await failure(api.delete('/contacts/3'))
    expect(error).toBeInstanceOf(BlockedError)
    expect(error.message).toBe('Sarah Chen is the main contact on 1 deal')
    expect((error as BlockedError).deals).toEqual(deals)
  })

  it('a blocked delete with no deals left is still a BlockedError', async () => {
    stubFetch(() => answer(409, { detail: 'Sarah Chen is the main contact on these deals', deals: [] }))
    const error = await failure(api.delete('/contacts/3'))
    expect(error).toBeInstanceOf(BlockedError)
    expect((error as BlockedError).deals).toEqual([])
  })

  it("a 409 without deals is a ConflictError with the server's message", async () => {
    stubFetch(() => answer(409, { detail: "You can't delete yourself." }))
    const error = await failure(api.delete('/users/1'))
    expect(error).toBeInstanceOf(ConflictError)
    expect(error).not.toBeInstanceOf(BlockedError)
    expect(error.status).toBe(409)
    expect(error.message).toBe("You can't delete yourself.")
    expect(alreadyShown(error)).toBe(false)
  })

  it('another refusal is a request error with its status', async () => {
    stubFetch(() => answer(400, { detail: 'Invalid host' }))
    const error = await failure(api.get('/deals'))
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(400)
    expect(error.message).toBe('Invalid host')
  })

  it('a refusal whose answer is not JSON says which status it had', async () => {
    stubFetch(() => new Response('Bad Request', { status: 400 }))
    expect((await failure(api.get('/deals'))).message).toBe('Request failed (400)')
  })
})

describe('server trouble', () => {
  const trouble = vi.fn()
  let stopListening: () => void

  beforeEach(() => {
    trouble.mockReset()
    stopListening = onServerTrouble(trouble)
  })
  afterEach(() => {
    stopListening()
    vi.unstubAllGlobals()
  })

  it('a request that gets no answer is a ServerDownError, and is reported', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    const error = await failure(api.get('/dashboard'))
    expect(error).toBeInstanceOf(ServerDownError)
    expect(error.status).toBe(0)
    expect(error.message).toBe("Accountable isn't responding")
    expect(trouble).toHaveBeenCalledTimes(1)
  })

  it('a server error (5xx) is a ServerDownError with its status, and is reported', async () => {
    stubFetch(() => answer(503, { detail: 'Service unavailable' }))
    const error = await failure(api.get('/dashboard'))
    expect(error).toBeInstanceOf(ServerDownError)
    expect(error.status).toBe(503)
    expect(trouble).toHaveBeenCalledTimes(1)
  })

  it('answers the server gives, even refusals, are not reported', async () => {
    stubFetch(() => answer(404, {}))
    await failure(api.get('/deals/99'))
    expect(trouble).not.toHaveBeenCalled()
  })

  it('a listener that stopped listening hears nothing more', async () => {
    stopListening()
    stubFetch(() => answer(500, {}))
    await failure(api.get('/dashboard'))
    expect(trouble).not.toHaveBeenCalled()
  })
})

describe('serverIsUp', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('asks /api/health, never from the cache', async () => {
    const fetch = stubFetch(() => answer(200, { status: 'ok' }))
    await expect(serverIsUp()).resolves.toBe(true)
    expect(fetch).toHaveBeenCalledWith('/api/health', { cache: 'no-store' })
  })

  it('is false when the health check fails or gets no answer', async () => {
    stubFetch(() => answer(500, {}))
    await expect(serverIsUp()).resolves.toBe(false)
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(serverIsUp()).resolves.toBe(false)
  })
})

describe('signing in to the API', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it("sends today's date on this device, not in UTC", async () => {
    // 00:30 on 16 Dec in Johannesburg, where the tests run, is still 15 Dec in UTC.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-15T22:30:00Z'))
    const fetch = stubFetch(() => answer(200, []))
    await api.get('/deals')
    expect(fetch.mock.calls[0][1]?.headers).toEqual({
      Authorization: `Bearer ${STAND_IN_TOKEN}`,
      'X-Today': '2026-12-16',
    })
  })

  it('sends nothing without a session', async () => {
    localStorage.removeItem(STORAGE_KEY)
    const fetch = stubFetch(() => answer(200, []))
    expect(await failure(api.get('/deals'))).toBeInstanceOf(SignedOutError)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a 401 ends the session in the browser, and says so', async () => {
    const states: SessionState[] = []
    const stop = onSessionChange((state) => states.push(state))
    await vi.waitFor(() => expect(states).toEqual([{ signedIn: true, ended: null }]))
    const fetch = stubFetch(() => answer(401, { detail: 'Sign in to continue' }))
    const error = await failure(api.get('/deals'))
    expect(error).toBeInstanceOf(SignedOutError)
    expect(error.status).toBe(401)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    await vi.waitFor(() => expect(states.at(-1)).toEqual({ signedIn: false, ended: 'ended' }))
    // Signing out of this browser only: the server is told to end this session, not every session.
    expect(fetch.mock.calls.map(([url]) => url).filter((url) => url.includes('/logout'))).toEqual([
      'http://localhost:3000/stand-in-auth/auth/v1/logout?scope=local',
    ])
    stop()
  })
})

describe('refused for a role or a deleted person (403)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("a 403 for a role says the role doesn't allow it and has the role reloaded", async () => {
    const shown = vi.spyOn(toast, 'error')
    const reload = vi.fn()
    const stop = onRoleRefused(reload)
    stubFetch(() => answer(403, { reason: 'role' }))
    const error = await failure(api.post('/organizations', { name: 'Acme' }))
    expect(error).toBeInstanceOf(ForbiddenError)
    expect((error as ForbiddenError).reason).toBe('role')
    expect(error.status).toBe(403)
    expect(shown).toHaveBeenCalledWith("Your role doesn't allow this. Ask an admin if you need it.")
    expect(ROLE_REFUSED).toBe("Your role doesn't allow this. Ask an admin if you need it.")
    expect(reload).toHaveBeenCalledTimes(1)
    expect(alreadyShown(error)).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    stop()
  })

  it('a 403 for a deleted person ends the session with its own reason', async () => {
    const reload = vi.fn()
    const stop = onRoleRefused(reload)
    const states: SessionState[] = []
    const stopWatching = onSessionChange((state) => states.push(state))
    await vi.waitFor(() => expect(states).toEqual([{ signedIn: true, ended: null }]))
    stubFetch(() => answer(403, { reason: 'removed' }))
    const error = await failure(api.get('/deals'))
    expect(error).toBeInstanceOf(ForbiddenError)
    expect((error as ForbiddenError).reason).toBe('removed')
    expect(alreadyShown(error)).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    await vi.waitFor(() => expect(states.at(-1)).toEqual({ signedIn: false, ended: 'removed' }))
    expect(reload).not.toHaveBeenCalled()
    stop()
    stopWatching()
  })
})
