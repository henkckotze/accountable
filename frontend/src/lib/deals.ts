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
 * or a probability pill), and the text shade that reads on white. The shades are the mockup's.
 */
export const STAGE_COLORS: Record<Stage, { solid: string; pale: string; tint: string; ink: string }> = {
  new: { solid: '#118AB2', pale: '#AED7E5', tint: '#DEEFF4', ink: '#0D6E8E' },
  qualified: { solid: '#FFC145', pale: '#FFEAC0', tint: '#FFF6E5', ink: '#8A5A00' },
  proposal: { solid: '#F78C6B', pale: '#FCD8CD', tint: '#FEEFEA', ink: '#B4461F' },
  negotiation: { solid: '#073B4C', pale: '#C8D4D8', tint: '#E9EDEF', ink: '#073B4C' },
  won: { solid: '#06D6A0', pale: '#AAF1DF', tint: '#DCF9F2', ink: '#037A5B' },
  lost: { solid: '#CDD8DB', pale: '#E4EAEB', tint: '#EBEFF1', ink: '#4F6D78' },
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
