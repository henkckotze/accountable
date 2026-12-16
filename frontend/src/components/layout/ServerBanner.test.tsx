import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { useContacts } from '@/lib/queries'
import { jsonResponse, makeContact, stubApi, testClient } from '@/test/render'
import { ServerBanner } from './ServerBanner'

const BANNER = "Accountable isn't responding. Check that npm run dev is still running."

/**
 * A backend that can be stopped and started. While it's down, every request gets no answer. While it
 * has errors, it answers its health check but every other request gets a server error. A health
 * check waits for `healthDelay`, when there is one, before it's answered.
 */
function stubServer() {
  const server = {
    up: false,
    erroring: false,
    healthDelay: null as Promise<void> | null,
    contacts: [makeContact(1, 'Sarah Chen', null)],
    healthChecks: () => requests.filter((request) => request.path === '/health').length,
  }
  const requests = stubApi(async ({ path }) => {
    if (path === '/health') await server.healthDelay
    if (!server.up) throw new TypeError('Failed to fetch')
    if (path === '/health') return jsonResponse({ status: 'ok' })
    return server.erroring ? jsonResponse({}, 500) : jsonResponse(server.contacts)
  })
  return server
}

function ContactNames() {
  const contacts = useContacts()
  return (
    <ul aria-label="Contacts">
      {contacts.data?.map((contact) => (
        <li key={contact.id}>{contact.name}</li>
      ))}
    </ul>
  )
}

function renderBanner() {
  const client = testClient({ contacts: [makeContact(1, 'Sarah Chen', null)] })
  return render(
    <QueryClientProvider client={client}>
      <ServerBanner />
      <ContactNames />
    </QueryClientProvider>,
  )
}

/** A request that gets no answer, as when the backend has stopped. */
async function failARequest() {
  await act(async () => {
    await api.get('/contacts').catch(() => {})
  })
}

/** Moves the clock on, and lets the answers that arrive meanwhile reach the screen. */
async function passTime(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
  for (let round = 0; round < 3; round += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
  }
}

/** Only the timeouts: the banner checks on a timeout, and the query library tells React on one. */
function useFakeTimeouts() {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ServerBanner (spec 5.10)', () => {
  it('shows nothing until a request fails', () => {
    stubServer()
    renderBanner()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('appears when a request gets no answer and the server is down', async () => {
    stubServer()
    renderBanner()
    await failARequest()
    expect(await screen.findByRole('alert')).toHaveTextContent(BANNER)
  })

  it('stays away when a request gets a server error but the server answers its health check', async () => {
    useFakeTimeouts()
    const server = stubServer()
    server.up = true
    server.erroring = true
    renderBanner()
    await failARequest()
    await passTime()
    expect(server.healthChecks()).toBe(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('checks again every 5 seconds, and goes away once the server answers', async () => {
    useFakeTimeouts()
    const server = stubServer()
    renderBanner()
    await failARequest()
    await passTime()
    expect(screen.getByRole('alert')).toHaveTextContent(BANNER)

    await passTime(5000)
    expect(server.healthChecks()).toBe(2)
    expect(screen.getByRole('alert')).toBeInTheDocument()

    server.up = true
    await passTime(5000)
    expect(server.healthChecks()).toBe(3)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reloads what is on screen once the server is back', async () => {
    useFakeTimeouts()
    const server = stubServer()
    renderBanner()
    expect(screen.getByRole('listitem')).toHaveTextContent('Sarah Chen')
    await failARequest()
    await passTime()

    server.up = true
    server.contacts = [makeContact(1, 'Sarah Chen-Park', null)]
    await passTime(5000)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('listitem')).toHaveTextContent('Sarah Chen-Park')
  })

  it('checks once when several requests fail together', async () => {
    useFakeTimeouts()
    const server = stubServer()
    renderBanner()
    await act(async () => {
      await Promise.all([api.get('/contacts').catch(() => {}), api.get('/deals').catch(() => {})])
    })
    await passTime()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(server.healthChecks()).toBe(1)
  })

  it('stops checking once it is gone from the page, even when a check was waiting for its answer', async () => {
    useFakeTimeouts()
    const server = stubServer()
    let answerHealthCheck = () => {}
    server.healthDelay = new Promise((resolve) => (answerHealthCheck = resolve))
    const { unmount } = renderBanner()
    await failARequest()
    unmount()
    answerHealthCheck()
    await passTime(15000)
    expect(server.healthChecks()).toBe(1)
  })
})
