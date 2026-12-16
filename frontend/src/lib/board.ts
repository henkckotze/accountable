// The board's data (spec 5.7): deals grouped into their six columns in board order, and moving a card
// in that data. The same move is made on the server by POST /deals/{id}/move, which applies the stage
// rules; this copy is only for showing the result at once, before the server answers.

import { isClosed, isOpen, STAGES, USUAL_PROBABILITY } from './deals'
import type { Deal, Stage } from './types'

export type Columns = Record<Stage, Deal[]>

export type Totals = { count: number; value: number; expected: number }

function emptyColumns<T>(make: () => T): Record<Stage, T> {
  return Object.fromEntries(STAGES.map((stage) => [stage, make()])) as Record<Stage, T>
}

/**
 * Each column's deals, in board order: by position, then oldest first for ties, the same order as the
 * server's (backend/rules/positions.py), so a move's index means the same place on both sides.
 */
export function buildColumns(deals: Deal[]): Columns {
  const columns = emptyColumns<Deal[]>(() => [])
  for (const deal of deals) columns[deal.stage].push(deal)
  for (const stage of STAGES) columns[stage].sort((a, b) => a.position - b.position || a.id - b.id)
  return columns
}

/** The number of deals, their value and their expected revenue (exact; only what's shown is rounded). */
export function totalsOf(deals: Pick<Deal, 'value' | 'probability'>[]): Totals {
  let value = 0
  let weighted = 0
  for (const deal of deals) {
    value += deal.value
    weighted += deal.value * deal.probability
  }
  return { count: deals.length, value, expected: weighted / 100 }
}

/** The board header's figures: all open deals. */
export function openTotals(columns: Columns): Totals {
  return totalsOf(STAGES.filter(isOpen).flatMap((stage) => columns[stage]))
}

export type Move = { dealId: number; stage: Stage; index: number }

/**
 * The deals after a card is dropped: taken out of its column, put into `stage` at `index` (counted
 * from 0 in the new column, past the end means last), and both columns numbered 0, 1, 2 ... again.
 * A change of stage also sets the new stage's usual probability, and Won or Lost sets today as the
 * close date. A move within a column changes only the place.
 */
export function applyMove(deals: Deal[], move: Move, today: string): Deal[] {
  const moving = deals.find((deal) => deal.id === move.dealId)
  if (!moving) return deals
  const columns = buildColumns(deals)
  const from = columns[moving.stage].filter((deal) => deal.id !== moving.id)
  const changed = moving.stage !== move.stage
  const moved: Deal = changed
    ? {
        ...moving,
        stage: move.stage,
        probability: USUAL_PROBABILITY[move.stage],
        close_date: isClosed(move.stage) ? today : moving.close_date,
      }
    : moving
  const to = changed ? [...columns[move.stage]] : from
  const index = Math.max(0, Math.min(move.index, to.length))
  to.splice(index, 0, moved)

  const updated = new Map<number, Deal>()
  const renumber = (column: Deal[]) =>
    column.forEach((deal, position) => {
      if (deal.position !== position || deal === moved)
        updated.set(deal.id, deal.position === position ? deal : { ...deal, position })
    })
  if (changed) renumber(from)
  renumber(to)
  return deals.map((deal) => updated.get(deal.id) ?? deal)
}

/**
 * The deals after the given moves, made in order. When one of several moves still saving fails, the
 * board is made again from the deals before the first of them with only the others, which is what the
 * server does: it never made the failed move, and made each other one on the deals it had.
 */
export function replayMoves(deals: Deal[], moves: Move[], today: string): Deal[] {
  return moves.reduce((current, move) => applyMove(current, move, today), deals)
}

/** Where a card is in the columns: its stage and index, or null. */
export function findCard(columns: Record<Stage, number[]>, id: number): { stage: Stage; index: number } | null {
  for (const stage of STAGES) {
    const index = columns[stage].indexOf(id)
    if (index !== -1) return { stage, index }
  }
  return null
}

/** The columns' card ids, for dragging. */
export function columnIds(columns: Columns): Record<Stage, number[]> {
  return Object.fromEntries(STAGES.map((stage) => [stage, columns[stage].map((deal) => deal.id)])) as Record<
    Stage,
    number[]
  >
}

/** Whether two versions of a deal look the same on a card (a renumbered position doesn't show). */
export function sameCardFace(a: Deal, b: Deal): boolean {
  return (
    a === b ||
    (a.id === b.id &&
      a.name === b.name &&
      a.value === b.value &&
      a.probability === b.probability &&
      a.stage === b.stage &&
      a.close_date === b.close_date &&
      a.organization?.name === b.organization?.name &&
      a.main_contact.name === b.main_contact.name)
  )
}

/**
 * Each column's deals for the card ids in `ids`. A column keeps its previous array while its cards
 * are the same and look the same, so a drop or a reload re-renders only the columns it changed.
 * Returns `previous` itself when no column changed.
 */
export function stableColumns(
  ids: Record<Stage, number[]>,
  byId: Map<number, Deal>,
  previous: Columns | null,
): Columns {
  const next = emptyColumns<Deal[]>(() => [])
  let changed = previous === null
  for (const stage of STAGES) {
    const list: Deal[] = []
    for (const id of ids[stage]) {
      const deal = byId.get(id)
      if (deal) list.push(deal)
    }
    const before = previous?.[stage]
    const same =
      before !== undefined && before.length === list.length && list.every((deal, i) => sameCardFace(deal, before[i]))
    next[stage] = same ? before : list
    if (!same) changed = true
  }
  return changed || !previous ? next : previous
}
