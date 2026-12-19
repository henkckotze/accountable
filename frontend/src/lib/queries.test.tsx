import {
  focusManager,
  notifyManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
  type QueryKey,
} from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FieldErrors, NotFoundError, ServerDownError, SignedOutError } from './api'
import { ME_KEY } from './me'
import {
  keys,
  makeQueryClient,
  notifyNow,
  TIMELINE_PAGE,
  useContact,
  useContacts,
  useCreateActivity,
  useCreateContact,
  useCreateDeal,
  useCreateOrganization,
  useDashboard,
  useDeal,
  useDeals,
  useDeleteActivity,
  useDeleteImpact,
  useDeleteRecord,
  useOrganization,
  useOrganizations,
  useTimeline,
  useUpdateActivity,
  useUpdateContact,
  useUpdateDeal,
  useUpdateOrganization,
} from './queries'

function answer(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** Answers each request with what `route` gives for it, and returns the stub to read what was sent. */
function stubFetch(route: (url: string, init?: RequestInit) => Response = () => answer(200, {})) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => route(url, init))
  vi.stubGlobal('fetch', fetch)
  return fetch
}

const urls = (fetch: ReturnType<typeof stubFetch>) => fetch.mock.calls.map(([url]) => url)

/** Runs a hook with the app's own query client, or the one given. */
function setup<T>(hook: () => T, client: QueryClient = makeQueryClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { ...renderHook(hook, { wrapper }), client }
}

/** What deleting contact 3 would affect, loaded only once `enabled` is turned on. */
function setupDeleteImpact() {
  const client = makeQueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(({ enabled }) => useDeleteImpact('contacts', 3, enabled), {
    wrapper,
    initialProps: { enabled: false },
  })
}

/** A client already holding what's on screen, so changes have something to mark out of date. */
function loadedClient(...queryKeys: QueryKey[]) {
  const client = makeQueryClient()
  for (const key of queryKeys) client.setQueryData(key, { loaded: true })
  return client
}

const outOfDate = (client: QueryClient, key: QueryKey) => client.getQueryState(key)?.isInvalidated

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('reading', () => {
  it.each([
    ['the dashboard', useDashboard, '/api/dashboard'],
    ['the organizations', useOrganizations, '/api/organizations'],
    ['the contacts', useContacts, '/api/contacts'],
    ['the deals', useDeals, '/api/deals'],
  ])('loads %s', async (_name, useList, url) => {
    const fetch = stubFetch(() => answer(200, [{ id: 1 }]))
    const { result } = setup(() => useList())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ id: 1 }])
    expect(urls(fetch)).toEqual([url])
  })

  it.each([
    ['an organization', () => useOrganization(2), '/api/organizations/2'],
    ['a contact', () => useContact(3), '/api/contacts/3'],
    ['a deal', () => useDeal(7), '/api/deals/7'],
  ])('loads %s by its id', async (_name, useRecord, url) => {
    const fetch = stubFetch(() => answer(200, { id: 1 }))
    const { result } = setup(() => useRecord())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(urls(fetch)).toEqual([url])
  })

  it('asks for nothing when the address has no proper id', async () => {
    const fetch = stubFetch()
    const { result } = setup(() => [useOrganization(Number.NaN), useContact(Number.NaN), useDeal(Number.NaN)])
    await act(async () => {})
    expect(result.current.every((query) => query.fetchStatus === 'idle')).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })

  it("asks only once for a record that doesn't exist", async () => {
    const fetch = stubFetch(() => answer(404, { detail: 'Deal not found' }))
    const { result } = setup(() => useDeal(99))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(NotFoundError)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('asks only once when the session has ended (401), and ends it in the browser', async () => {
    const fetch = stubFetch(() => answer(401, { detail: 'Sign in to continue' }))
    const client = makeQueryClient()
    client.setQueryDefaults(keys.record('deals', 7), { retryDelay: 0 })
    const { result } = setup(() => useDeal(7), client)
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(SignedOutError)
    expect(urls(fetch).filter((url) => url.startsWith('/api/'))).toEqual(['/api/deals/7'])
  })

  it('asks once more when the server is down, then gives up', async () => {
    const fetch = stubFetch(() => answer(503))
    const client = makeQueryClient()
    client.setQueryDefaults(keys.record('deals', 7), { retryDelay: 0 })
    const { result } = setup(() => useDeal(7), client)
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ServerDownError)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('reloads the dashboard when the browser tab is brought back into view', async () => {
    const fetch = stubFetch(() => answer(200, {}))
    const { result } = setup(() => useDashboard())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    try {
      act(() => {
        focusManager.setFocused(false)
        focusManager.setFocused(true)
      })
      await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    } finally {
      focusManager.setFocused(undefined)
    }
  })

  it('loads a timeline a page at a time, until there is no more', async () => {
    const fetch = stubFetch((url) => answer(200, { entries: [], has_more: url.endsWith('offset=0') }))
    const { result } = setup(() => useTimeline('deals', 7))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.hasNextPage).toBe(true)
    await act(() => result.current.fetchNextPage())
    await waitFor(() => expect(result.current.hasNextPage).toBe(false))
    expect(urls(fetch)).toEqual([
      `/api/deals/7/timeline?limit=${TIMELINE_PAGE}&offset=0`,
      `/api/deals/7/timeline?limit=${TIMELINE_PAGE}&offset=${TIMELINE_PAGE}`,
    ])
  })

  it('loads what a delete would affect only once asked to', async () => {
    const fetch = stubFetch(() => answer(200, { activities: 2, blocking_deals: [] }))
    const { result, rerender } = setupDeleteImpact()
    await act(async () => {})
    expect(fetch).not.toHaveBeenCalled()
    rerender({ enabled: true })
    await waitFor(() => expect(result.current.data).toEqual({ activities: 2, blocking_deals: [] }))
    expect(urls(fetch)).toEqual(['/api/contacts/3/delete-impact'])
  })
})

describe('notifyNow', () => {
  /** Subscribes to a query the way useQuery does, and records each value the screen would get. */
  function watch(client: QueryClient) {
    const seen: unknown[] = []
    const observer = new QueryObserver(client, { queryKey: ['figure'], enabled: false })
    const stop = observer.subscribe(notifyManager.batchCalls((result) => seen.push(result.data)))
    return { seen, stop }
  }

  it('without it, a change reaches the screen a moment later, with the others made together', async () => {
    const client = new QueryClient()
    const { seen, stop } = watch(client)
    client.setQueryData(['figure'], 1)
    expect(seen).toEqual([])
    await waitFor(() => expect(seen).toEqual([1]))
    stop()
  })

  it('with it, a change reaches the screen before it returns', () => {
    const client = new QueryClient()
    const { seen, stop } = watch(client)
    notifyNow(() => client.setQueryData(['figure'], 2))
    expect(seen).toEqual([2])
    stop()
  })

  it('a change that fails leaves later changes to wait as usual', () => {
    const client = new QueryClient()
    const { seen, stop } = watch(client)
    expect(() =>
      notifyNow(() => {
        throw new Error('Change failed')
      }),
    ).toThrow('Change failed')
    client.setQueryData(['figure'], 3)
    expect(seen).toEqual([])
    stop()
  })
})

/** Every change, so each test can make any of them. */
function useChanges() {
  return {
    createOrganization: useCreateOrganization(),
    updateOrganization: useUpdateOrganization(),
    createContact: useCreateContact(),
    updateContact: useUpdateContact(),
    createDeal: useCreateDeal(),
    updateDeal: useUpdateDeal(),
    createActivity: useCreateActivity(),
    updateActivity: useUpdateActivity(),
    deleteActivity: useDeleteActivity(),
  }
}

type Changes = ReturnType<typeof useChanges>

const ORGANIZATION = { name: 'Acme', website: null, industry: null, notes: null }
const CONTACT = {
  name: 'Sarah Chen',
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  status: 'lead' as const,
}
const DEAL = {
  name: 'Brightline renewal',
  main_contact_id: 3,
  organization_id: null,
  stage: 'new' as const,
  value: 12_500,
  probability: 10,
  close_date: '2027-01-31',
}
const ACTIVITY = { type: 'call' as const, description: 'Called', follow_up_date: null, deal_id: 7 }

describe('changes', () => {
  it.each<[string, (changes: Changes) => Promise<unknown>, string, string, unknown]>([
    [
      'adding an organization',
      (c) => c.createOrganization.mutateAsync(ORGANIZATION),
      'POST',
      '/api/organizations',
      ORGANIZATION,
    ],
    [
      'editing an organization',
      (c) => c.updateOrganization.mutateAsync({ id: 2, input: ORGANIZATION }),
      'PATCH',
      '/api/organizations/2',
      ORGANIZATION,
    ],
    ['adding a contact', (c) => c.createContact.mutateAsync(CONTACT), 'POST', '/api/contacts', CONTACT],
    [
      'editing a contact',
      (c) => c.updateContact.mutateAsync({ id: 3, input: CONTACT }),
      'PATCH',
      '/api/contacts/3',
      CONTACT,
    ],
    ['adding a deal', (c) => c.createDeal.mutateAsync(DEAL), 'POST', '/api/deals', DEAL],
    [
      'editing a deal',
      (c) => c.updateDeal.mutateAsync({ id: 7, input: { stage: 'won' } }),
      'PATCH',
      '/api/deals/7',
      { stage: 'won' },
    ],
    ['logging an activity', (c) => c.createActivity.mutateAsync(ACTIVITY), 'POST', '/api/activities', ACTIVITY],
    [
      'marking a follow-up done',
      (c) => c.updateActivity.mutateAsync({ id: 5, input: { follow_up_done: true } }),
      'PATCH',
      '/api/activities/5',
      { follow_up_done: true },
    ],
    ['deleting an activity', (c) => c.deleteActivity.mutateAsync(5), 'DELETE', '/api/activities/5', undefined],
  ])('%s is saved, then everything on screen but who you are reloads', async (_name, change, method, url, body) => {
    const fetch = stubFetch(() => answer(200, { id: 1 }))
    const client = loadedClient(keys.dashboard, keys.list('deals'), keys.record('contacts', 3), ME_KEY)
    const { result } = setup(useChanges, client)
    await act(() => change(result.current))
    const [sentUrl, init] = fetch.mock.calls[0]
    expect(sentUrl).toBe(url)
    expect(init?.method).toBe(method)
    expect(init?.body === undefined ? undefined : JSON.parse(String(init.body))).toEqual(body)
    expect(outOfDate(client, keys.dashboard)).toBe(true)
    expect(outOfDate(client, keys.list('deals'))).toBe(true)
    expect(outOfDate(client, keys.record('contacts', 3))).toBe(true)
    expect(outOfDate(client, ME_KEY)).toBe(false)
  })

  it('a change the server refuses gives its field errors, and leaves the screen as it was', async () => {
    stubFetch(() => answer(422, { errors: { name: 'Enter a name' } }))
    const client = loadedClient(keys.dashboard)
    const { result } = setup(useChanges, client)
    let error: unknown
    await act(() => result.current.createContact.mutateAsync(CONTACT).catch((e: unknown) => (error = e)))
    expect(error).toBeInstanceOf(FieldErrors)
    expect((error as FieldErrors).errors).toEqual({ name: 'Enter a name' })
    expect(outOfDate(client, keys.dashboard)).toBe(false)
  })
})

describe('useDeleteRecord', () => {
  const others = [keys.dashboard, keys.list('deals'), keys.record('deals', 8), keys.record('contacts', 3)]
  const own = [keys.record('deals', 7), keys.timeline('deals', 7), keys.impact('deals', 7)]

  it("deletes the record, and reloads everything but the record's own data and who you are", async () => {
    const fetch = stubFetch(() => answer(204))
    const client = loadedClient(...others, ...own, ME_KEY)
    const { result } = setup(() => useDeleteRecord('deals'), client)
    await act(() => result.current.mutateAsync(7))
    expect(fetch).toHaveBeenCalledWith('/api/deals/7', expect.objectContaining({ method: 'DELETE', body: undefined }))
    for (const key of others) expect(outOfDate(client, key)).toBe(true)
    for (const key of own) expect(outOfDate(client, key)).toBe(false)
    expect(outOfDate(client, ME_KEY)).toBe(false)
  })

  it("drops the record's own data a second later, once nothing shows it", async () => {
    stubFetch(() => answer(204))
    const client = loadedClient(...others, ...own)
    const { result } = setup(() => useDeleteRecord('deals'), client)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(() => result.current.mutateAsync(7))
    vi.advanceTimersByTime(999)
    expect(client.getQueryData(keys.record('deals', 7))).toBeDefined()
    vi.advanceTimersByTime(1)
    for (const key of own) expect(client.getQueryData(key)).toBeUndefined()
    for (const key of others) expect(client.getQueryData(key)).toBeDefined()
  })

  it('a delete the server refuses changes nothing on screen', async () => {
    stubFetch(() => answer(409, { detail: 'Blocked', deals: [{ id: 7, name: 'Brightline renewal' }] }))
    const client = loadedClient(...others, ...own)
    const { result } = setup(() => useDeleteRecord('contacts'), client)
    await act(() => result.current.mutateAsync(3).catch(() => {}))
    expect(outOfDate(client, keys.dashboard)).toBe(false)
    expect(client.getQueryData(keys.record('contacts', 3))).toBeDefined()
  })
})
