import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildColumns } from '@/lib/board'
import { keys } from '@/lib/queries'
import type { Deal, MoveResult, Stage } from '@/lib/types'
import { moveMessage, useMoveDeal } from './useMoveDeal'

function deal(id: number, stage: Stage, position: number): Deal {
  return {
    id,
    name: `Deal ${id}`,
    organization_id: null,
    organization: null,
    main_contact_id: 1,
    main_contact: { id: 1, name: 'Sarah Chen' },
    stage,
    value: 1000,
    probability: { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }[stage],
    close_date: '2027-01-31',
    position,
    created_at: '2026-10-01T09:00:00Z',
    updated_at: '2026-10-01T09:00:00Z',
  }
}

// New: 1, 2. Proposal: 3.
const DEALS = [deal(1, 'new', 0), deal(2, 'new', 1), deal(3, 'proposal', 0)]

/** Each move's save waits until the test answers it, by the deal's id. */
const answers = new Map<number, (ok: boolean) => void>()

function stubMoves() {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const id = Number(/\/deals\/(\d+)\/move/.exec(String(input))![1])
    const ok = await new Promise<boolean>((resolve) => answers.set(id, resolve))
    if (!ok) return new Response('{}', { status: 409, headers: { 'Content-Type': 'application/json' } })
    const moved = { ...DEALS.find((d) => d.id === id)!, stage: 'proposal' as Stage }
    return new Response(JSON.stringify({ deal: moved, from_stage: 'new', contact_became_customer: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
}

function setup({ loaded = true } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  if (loaded) client.setQueryData(keys.list('deals'), DEALS)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const { result } = renderHook(() => useMoveDeal(() => {}), { wrapper })
  const board = () => {
    const columns = buildColumns(client.getQueryData<Deal[]>(keys.list('deals'))!)
    return { new: columns.new.map((d) => d.id), proposal: columns.proposal.map((d) => d.id) }
  }
  const answer = async (id: number, ok: boolean) => {
    await waitFor(() => expect(answers.has(id)).toBe(true))
    await act(async () => answers.get(id)!(ok))
  }
  return { move: result.current, board, answer, client }
}

describe('useMoveDeal', () => {
  beforeEach(() => {
    answers.clear()
    stubMoves()
  })
  afterEach(() => vi.restoreAllMocks())

  it('a failed move puts its card back', async () => {
    const { move, board, answer } = setup()
    act(() => move({ dealId: 1, stage: 'proposal', index: 0 }))
    expect(board()).toEqual({ new: [2], proposal: [1, 3] })
    await answer(1, false)
    await waitFor(() => expect(board()).toEqual({ new: [1, 2], proposal: [3] }))
  })

  it('a failed move puts back only its own card, while another move is still saving', async () => {
    const { move, board, answer } = setup()
    act(() => move({ dealId: 1, stage: 'proposal', index: 0 }))
    act(() => move({ dealId: 2, stage: 'proposal', index: 0 }))
    expect(board()).toEqual({ new: [], proposal: [2, 1, 3] })

    await answer(1, false)
    await waitFor(() => expect(board()).toEqual({ new: [1], proposal: [2, 3] }))
    await answer(2, true)
    expect(board()).toEqual({ new: [1], proposal: [2, 3] })
  })

  it("a move that failed earlier doesn't come back when a later one fails too", async () => {
    const { move, board, answer } = setup()
    act(() => move({ dealId: 1, stage: 'proposal', index: 0 }))
    act(() => move({ dealId: 2, stage: 'proposal', index: 0 }))

    await answer(1, false)
    await waitFor(() => expect(board()).toEqual({ new: [1], proposal: [2, 3] }))
    await answer(2, false)
    await waitFor(() => expect(board()).toEqual({ new: [1, 2], proposal: [3] }))
  })

  it('a move made before the deals have loaded is still sent, and its failure leaves nothing to put back', async () => {
    const { move, answer, client } = setup({ loaded: false })
    act(() => move({ dealId: 1, stage: 'proposal', index: 0 }))
    await answer(1, false)
    expect(client.getQueryData(keys.list('deals'))).toBeUndefined()
  })
})

describe('moveMessage', () => {
  const TODAY = '2026-12-15'

  function result(from: Stage, to: Partial<Deal>, contactBecameCustomer = false): MoveResult {
    return { deal: { ...deal(7, from, 0), ...to }, from_stage: from, contact_became_customer: contactBecameCustomer }
  }

  it('a move to Won gives the close date, and the new customer', () => {
    expect(moveMessage(result('negotiation', { stage: 'won', close_date: TODAY }, true), TODAY)).toEqual({
      text: 'Marked as won. Close date set to 15 Dec 2026. Sarah Chen is now a customer.',
      editAction: false,
    })
    expect(moveMessage(result('negotiation', { stage: 'won', close_date: TODAY }), TODAY)).toEqual({
      text: 'Marked as won. Close date set to 15 Dec 2026.',
      editAction: false,
    })
  })

  it('a move to Lost gives the close date', () => {
    expect(moveMessage(result('proposal', { stage: 'lost', close_date: TODAY }), TODAY)).toEqual({
      text: 'Marked as lost. Close date set to 15 Dec 2026.',
      editAction: false,
    })
  })

  it('a closed deal opened again after its close date offers to edit it', () => {
    expect(moveMessage(result('won', { stage: 'qualified', close_date: '2026-12-14' }), TODAY)).toEqual({
      text: 'Deal 7 is open again, and its close date has passed.',
      editAction: true,
    })
    expect(moveMessage(result('lost', { stage: 'new', close_date: TODAY }), TODAY)).toBeNull()
  })

  it('says nothing for a move between open stages, or within a column', () => {
    expect(moveMessage(result('new', { stage: 'proposal', close_date: '2026-01-01' }), TODAY)).toBeNull()
    expect(moveMessage(result('won', { stage: 'won', close_date: '2026-01-01' }), TODAY)).toBeNull()
  })
})
