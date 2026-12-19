import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, MAYA, stubApi, testClient } from '@/test/render'
import { ME_KEY, useMe, useSetName } from './me'

afterEach(() => vi.unstubAllGlobals())

function wrapper(client = testClient({ role: null })) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
}

describe('useMe (common.md, Your menu)', () => {
  it('asks the API who you are', async () => {
    const requests = stubApi(() => jsonResponse(MAYA))
    const { result } = renderHook(() => useMe(), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.data).toEqual(MAYA))
    expect(requests).toEqual([{ method: 'GET', path: '/me', body: undefined }])
  })
})

describe('useSetName', () => {
  it('saves the name, shows it at once, and reloads every record loaded so they show it too', async () => {
    const client = testClient()
    client.setQueryData(ME_KEY, { ...MAYA, name: null })
    client.setQueryData(['organizations', 1], { id: 1 })
    const requests = stubApi(() => jsonResponse({ ...MAYA, name: 'Maya O.' }))
    const { result } = renderHook(() => useSetName(), { wrapper: wrapper(client) })

    await act(() => result.current.mutateAsync('Maya O.'))

    expect(requests).toEqual([{ method: 'PATCH', path: '/me', body: { name: 'Maya O.' } }])
    expect(client.getQueryData(ME_KEY)).toEqual({ ...MAYA, name: 'Maya O.' })
    expect(client.getQueryState(['organizations', 1])?.isInvalidated).toBe(true)
    // Your own details came back with the answer, so they aren't asked for again.
    expect(client.getQueryState(ME_KEY)?.isInvalidated).toBe(false)
  })
})
