import { useQuery, type QueryClient } from '@tanstack/react-query'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { signOut, STORAGE_KEY } from '@/lib/auth'
import { renderWithApp, testClient } from '@/test/render'
import { standInSession } from '@/test/session'
import { SessionGate } from './SessionGate'

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function TheApp() {
  const deals = useQuery({ queryKey: ['deals'], queryFn: () => api.get<{ name: string }[]>('/deals') })
  return <p>The app: {deals.data?.map((deal) => deal.name).join(', ')}</p>
}

function renderGate(client: QueryClient = testClient()) {
  return {
    client,
    ...renderWithApp(
      <SessionGate>
        <TheApp />
      </SessionGate>,
      client,
    ),
  }
}

describe('SessionGate', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shows the app with a session', async () => {
    vi.stubGlobal('fetch', async () => answer(200, [{ name: 'Brightline renewal' }]))
    renderGate()
    expect(await screen.findByText('The app: Brightline renewal')).toBeInTheDocument()
  })

  it('shows only the sign-in screen without one, and asks the API for nothing', async () => {
    localStorage.removeItem(STORAGE_KEY)
    const fetch = vi.fn(async () => answer(200, []))
    vi.stubGlobal('fetch', fetch)
    renderGate()
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText(/The app/)).not.toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('opens the app once the person signs in', async () => {
    localStorage.removeItem(STORAGE_KEY)
    vi.stubGlobal('fetch', async (url: string) =>
      url.includes('/token') ? answer(200, standInSession('new-token')) : answer(200, [{ name: 'Quillsoft support' }]),
    )
    renderGate()
    await userEvent.type(await screen.findByLabelText('Email'), 'maya@accountable.example')
    await userEvent.type(screen.getByLabelText('Password'), 'stand-in{Enter}')
    expect(await screen.findByText('The app: Quillsoft support')).toBeInTheDocument()
  })

  it('after a 401, says the session has ended, and clears the data', async () => {
    vi.stubGlobal('fetch', async () => answer(401, { detail: 'Sign in to continue' }))
    const { client } = renderGate()
    client.setQueryData(['contacts'], [{ name: 'Sarah Chen' }])
    expect(await screen.findByRole('status')).toHaveTextContent('Your session has ended. Sign in again.')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(client.getQueryData(['contacts'])).toBeUndefined()
  })

  it('signing out shows the sign-in screen, with no notice, and empties the cache', async () => {
    vi.stubGlobal('fetch', async () => answer(200, [{ name: 'Brightline renewal' }]))
    const { client } = renderGate()
    await screen.findByText('The app: Brightline renewal')
    await act(() => signOut())
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(client.getQueryCache().getAll()).toEqual([])
  })

  it('signing out in another tab signs out this one too', async () => {
    vi.stubGlobal('fetch', async () => answer(200, [{ name: 'Brightline renewal' }]))
    const { client } = renderGate()
    await screen.findByText('The app: Brightline renewal')
    const otherTab = new BroadcastChannel(STORAGE_KEY)
    localStorage.removeItem(STORAGE_KEY)
    otherTab.postMessage({ event: 'SIGNED_OUT', session: null })
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(client.getQueryCache().getAll()).toEqual([])
    otherTab.close()
  })
})
