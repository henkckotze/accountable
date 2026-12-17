// Stages, their colours and usual probabilities, expected revenue and lateness (spec 3 and 6).

import type { ContactStatus, Deal, Stage } from './types'

export const STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']
export const OPEN_STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation']

export const STAGE_NAMES: Record<Stage, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
}

export const USUAL_PROBABILITY: Record<Stage, number> = {
  new: 10,
  qualified: 25,
  proposal: 50,
  negotiation: 75,
  won: 100,
  lost: 0,
}

/**
 * Each stage's colour: the solid fill, a pale shade (behind a meter), a lighter tint (behind a badge
 * or a probability pill), and the text on that tint. Each is a token in index.css, with a light and a
 * dark value, so the colours switch with the mode.
 */
export const STAGE_COLORS: Record<Stage, { solid: string; pale: string; tint: string; ink: string }> = {
  new: {
    solid: 'var(--stage-new)',
    pale: 'var(--stage-new-pale)',
    tint: 'var(--stage-new-tint)',
    ink: 'var(--stage-new-ink)',
  },
  qualified: {
    solid: 'var(--stage-qualified)',
    pale: 'var(--stage-qualified-pale)',
    tint: 'var(--stage-qualified-tint)',
    ink: 'var(--stage-qualified-ink)',
  },
  proposal: {
    solid: 'var(--stage-proposal)',
    pale: 'var(--stage-proposal-pale)',
    tint: 'var(--stage-proposal-tint)',
    ink: 'var(--stage-proposal-ink)',
  },
  negotiation: {
    solid: 'var(--stage-negotiation)',
    pale: 'var(--stage-negotiation-pale)',
    tint: 'var(--stage-negotiation-tint)',
    ink: 'var(--stage-negotiation-ink)',
  },
  won: {
    solid: 'var(--stage-won)',
    pale: 'var(--stage-won-pale)',
    tint: 'var(--stage-won-tint)',
    ink: 'var(--stage-won-ink)',
  },
  lost: {
    solid: 'var(--stage-lost)',
    pale: 'var(--stage-lost-pale)',
    tint: 'var(--stage-lost-tint)',
    ink: 'var(--stage-lost-ink)',
  },
}

export const STATUS_NAMES: Record<ContactStatus, string> = {
  lead: 'Lead',
  qualified: 'Qualified',
  customer: 'Customer',
}

export const STATUS_COLORS: Record<ContactStatus, { solid: string; tint: string }> = {
  lead: { solid: STAGE_COLORS.new.solid, tint: STAGE_COLORS.new.tint },
  qualified: { solid: STAGE_COLORS.qualified.solid, tint: STAGE_COLORS.qualified.tint },
  customer: { solid: STAGE_COLORS.won.solid, tint: STAGE_COLORS.won.tint },
}

export function isOpen(stage: Stage): boolean {
  return OPEN_STAGES.includes(stage)
}

export function isClosed(stage: Stage): boolean {
  return stage === 'won' || stage === 'lost'
}

/** Value times probability divided by 100, exact. Only what's shown is rounded. */
export function expectedRevenue(value: number, probability: number): number {
  return (value * probability) / 100
}

/** Totals add the exact amounts: the sum of value times probability, divided by 100 once. */
export function totals(deals: Pick<Deal, 'value' | 'probability'>[]): {
  count: number
  value: number
  expected: number
} {
  let value = 0
  let weighted = 0
  for (const deal of deals) {
    value += deal.value
    weighted += deal.value * deal.probability
  }
  return { count: deals.length, value, expected: weighted / 100 }
}

/** Late: an open stage and a close date before today. Dates compare as 'YYYY-MM-DD' strings. */
export function isLate(stage: Stage, closeDate: string, today: string): boolean {
  return isOpen(stage) && closeDate < today
}
