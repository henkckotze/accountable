import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  api,
  ApiError,
  BlockedError,
  FieldErrors,
  NotFoundError,
  onServerTrouble,
  serverIsUp,
  ServerDownError,
} from './api'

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
    expect(fetch).toHaveBeenCalledWith('/api/organizations', { method: 'GET', headers: undefined, body: undefined })
  })

  it('sends changes as JSON, with the method each change needs', async () => {
    const fetch = stubFetch(() => answer(200, {}))
    await api.post('/contacts', { name: 'Sarah Chen' })
    await api.patch('/contacts/3', { phone: null })
    await api.post('/deals/7/move')
    const json = { 'Content-Type': 'application/json' }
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
    expect(fetch).toHaveBeenCalledWith('/api/deals/7', { method: 'DELETE', headers: undefined, body: undefined })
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

  it('a 409 with an empty answer is blocked by no named deals', async () => {
    stubFetch(() => answer(409, {}))
    const error = await failure(api.delete('/contacts/3'))
    expect(error).toBeInstanceOf(BlockedError)
    expect((error as BlockedError).deals).toEqual([])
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
