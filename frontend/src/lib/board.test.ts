import { describe, expect, it } from 'vitest'
import {
  applyMove,
  buildColumns,
  columnIds,
  openTotals,
  replayMoves,
  sameCardFace,
  stableColumns,
  totalsOf,
} from './board'
import type { Deal, Stage } from './types'

const TODAY = '2026-12-15'

function deal(id: number, stage: Stage, position: number, value = 1000, probability?: number): Deal {
  const usual = { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }[stage]
  return {
    id,
    name: `Deal ${id}`,
    organization_id: null,
    organization: null,
    main_contact_id: 1,
    main_contact: { id: 1, name: 'Sarah Chen' },
    stage,
    value,
    probability: probability ?? usual,
    close_date: '2027-01-31',
    position,
    created_at: '2026-10-01T09:00:00Z',
    updated_at: '2026-10-01T09:00:00Z',
  }
}

// New: 1, 2, 3, 4. Proposal: 5, 6. Lost is empty.
const DEALS = [
  deal(1, 'new', 0),
  deal(2, 'new', 1),
  deal(3, 'new', 2),
  deal(4, 'new', 3),
  deal(5, 'proposal', 0, 5000),
  deal(6, 'proposal', 1, 3000),
]

const order = (deals: Deal[], stage: Stage) => buildColumns(deals)[stage].map((d) => [d.id, d.position])

describe('buildColumns', () => {
  it('groups the deals by stage in board order', () => {
    const shuffled = [DEALS[3], DEALS[5], DEALS[0], DEALS[4], DEALS[2], DEALS[1]]
    const columns = buildColumns(shuffled)
    expect(columns.new.map((d) => d.id)).toEqual([1, 2, 3, 4])
    expect(columns.proposal.map((d) => d.id)).toEqual([5, 6])
    expect(columns.lost).toEqual([])
  })

  it('puts the older deal first when two share a place, as the server does', () => {
    const columns = buildColumns([deal(9, 'qualified', 0), deal(7, 'qualified', 0), deal(8, 'qualified', 1)])
    expect(columns.qualified.map((d) => d.id)).toEqual([7, 9, 8])
  })
})

describe('replayMoves', () => {
  it('makes the moves in order, as the server does', () => {
    const moves = [
      { dealId: 1, stage: 'proposal' as Stage, index: 0 },
      { dealId: 2, stage: 'proposal' as Stage, index: 1 },
    ]
    const after = replayMoves(DEALS, moves, TODAY)
    expect(order(after, 'proposal')).toEqual([
      [1, 0],
      [2, 1],
      [5, 2],
      [6, 3],
    ])
    expect(order(after, 'new')).toEqual([
      [3, 0],
      [4, 1],
    ])
  })

  it('with no moves, gives the deals back as they were', () => {
    expect(replayMoves(DEALS, [], TODAY)).toBe(DEALS)
  })
})

describe('applyMove', () => {
  it('moves a card down within its column', () => {
    const after = applyMove(DEALS, { dealId: 1, stage: 'new', index: 2 }, TODAY)
    expect(order(after, 'new')).toEqual([
      [2, 0],
      [3, 1],
      [1, 2],
      [4, 3],
    ])
  })

  it('moves a card up within its column, changing nothing but the place', () => {
    const after = applyMove(DEALS, { dealId: 4, stage: 'new', index: 0 }, TODAY)
    expect(order(after, 'new')).toEqual([
      [4, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ])
    const moved = after.find((d) => d.id === 4)!
    expect(moved.probability).toBe(10)
    expect(moved.close_date).toBe('2027-01-31')
  })

  it('moves a card to another column, numbering both columns again', () => {
    const after = applyMove(DEALS, { dealId: 2, stage: 'proposal', index: 1 }, TODAY)
    expect(order(after, 'new')).toEqual([
      [1, 0],
      [3, 1],
      [4, 2],
    ])
    expect(order(after, 'proposal')).toEqual([
      [5, 0],
      [2, 1],
      [6, 2],
    ])
    expect(after.find((d) => d.id === 2)).toMatchObject({
      stage: 'proposal',
      probability: 50,
      close_date: '2027-01-31',
    })
  })

  it('moves a card into an empty column', () => {
    const after = applyMove(DEALS, { dealId: 3, stage: 'qualified', index: 0 }, TODAY)
    expect(order(after, 'qualified')).toEqual([[3, 0]])
    expect(after.find((d) => d.id === 3)!.probability).toBe(25)
  })

  it('puts a card last when the index is past the end', () => {
    const after = applyMove(DEALS, { dealId: 1, stage: 'proposal', index: 99 }, TODAY)
    expect(order(after, 'proposal')).toEqual([
      [5, 0],
      [6, 1],
      [1, 2],
    ])
  })

  it('gives Won and Lost today as the close date and their probability', () => {
    const won = applyMove(DEALS, { dealId: 5, stage: 'won', index: 0 }, TODAY).find((d) => d.id === 5)!
    expect(won).toMatchObject({ stage: 'won', probability: 100, close_date: TODAY })
    const lost = applyMove(DEALS, { dealId: 6, stage: 'lost', index: 0 }, TODAY).find((d) => d.id === 6)!
    expect(lost).toMatchObject({ stage: 'lost', probability: 0, close_date: TODAY })
  })

  it('a probability set by hand becomes the usual one when the stage changes, and stays within a column', () => {
    const handSet = [...DEALS.slice(0, 5), deal(6, 'proposal', 1, 3000, 35)]
    expect(
      applyMove(handSet, { dealId: 6, stage: 'proposal', index: 0 }, TODAY).find((d) => d.id === 6)!.probability,
    ).toBe(35)
    expect(
      applyMove(handSet, { dealId: 6, stage: 'negotiation', index: 0 }, TODAY).find((d) => d.id === 6)!.probability,
    ).toBe(75)
  })

  it("leaves other deals' objects alone when their place doesn't change", () => {
    const after = applyMove(DEALS, { dealId: 4, stage: 'proposal', index: 2 }, TODAY)
    expect(after[0]).toBe(DEALS[0])
    expect(after[4]).toBe(DEALS[4])
  })
})

describe('totals', () => {
  it("the board's open totals and each column's, before and after a move", () => {
    const before = buildColumns(DEALS)
    expect(totalsOf(before.new)).toEqual({ count: 4, value: 4000, expected: 400 })
    expect(totalsOf(before.proposal)).toEqual({ count: 2, value: 8000, expected: 4000 })
    expect(openTotals(before)).toEqual({ count: 6, value: 12000, expected: 4400 })

    const after = buildColumns(applyMove(DEALS, { dealId: 5, stage: 'won', index: 0 }, TODAY))
    expect(totalsOf(after.proposal)).toEqual({ count: 1, value: 3000, expected: 1500 })
    expect(totalsOf(after.won)).toEqual({ count: 1, value: 5000, expected: 5000 })
    expect(openTotals(after)).toEqual({ count: 5, value: 7000, expected: 1900 })
  })
})

describe('stableColumns', () => {
  const byId = (deals: Deal[]) => new Map(deals.map((d) => [d.id, d]))

  it('keeps every column, and the whole, when nothing on the cards changed', () => {
    const first = stableColumns(columnIds(buildColumns(DEALS)), byId(DEALS), null)
    // A reload gives new objects with the same content.
    const reloaded = DEALS.map((d) => ({ ...d, updated_at: '2026-12-15T10:00:00Z' }))
    expect(stableColumns(columnIds(buildColumns(reloaded)), byId(reloaded), first)).toBe(first)
  })

  it('gives new arrays only to the columns a move changes', () => {
    const first = stableColumns(columnIds(buildColumns(DEALS)), byId(DEALS), null)
    const moved = applyMove(DEALS, { dealId: 4, stage: 'proposal', index: 0 }, TODAY)
    const next = stableColumns(columnIds(buildColumns(moved)), byId(moved), first)
    expect(next.new).not.toBe(first.new)
    expect(next.proposal).not.toBe(first.proposal)
    expect(next.proposal.map((d) => d.id)).toEqual([4, 5, 6])
    expect(next.won).toBe(first.won)
    expect(next.lost).toBe(first.lost)
  })

  it('gives a column a new array when a card in it looks different', () => {
    const first = stableColumns(columnIds(buildColumns(DEALS)), byId(DEALS), null)
    const edited = DEALS.map((d) => (d.id === 6 ? { ...d, value: 3500 } : d))
    const next = stableColumns(columnIds(buildColumns(edited)), byId(edited), first)
    expect(next.proposal).not.toBe(first.proposal)
    expect(next.proposal[1].value).toBe(3500)
    expect(next.new).toBe(first.new)
  })
})

describe('sameCardFace', () => {
  it('ignores the position and times, and sees everything a card shows', () => {
    const a = deal(1, 'new', 0)
    expect(sameCardFace(a, { ...a, position: 7, updated_at: '2026-12-15T10:00:00Z' })).toBe(true)
    expect(sameCardFace(a, { ...a, name: 'Renamed' })).toBe(false)
    expect(sameCardFace(a, { ...a, value: 1 })).toBe(false)
    expect(sameCardFace(a, { ...a, probability: 30 })).toBe(false)
    expect(sameCardFace(a, { ...a, close_date: '2027-02-01' })).toBe(false)
    expect(sameCardFace(a, { ...a, organization: { id: 2, name: 'Quillsoft' } })).toBe(false)
    expect(sameCardFace(a, { ...a, main_contact: { id: 2, name: 'Ravi Patel' } })).toBe(false)
  })
})
