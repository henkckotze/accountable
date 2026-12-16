import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Stage } from '@/lib/types'
import { StageTrack } from './StageTrack'

function steps(stage: Stage) {
  render(<StageTrack stage={stage} />)
  return within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('listitem')
}

const names = (items: HTMLElement[]) => items.map((item) => item.textContent)
const current = (items: HTMLElement[]) => items.filter((item) => item.getAttribute('aria-current') === 'step')

describe('StageTrack (spec 5.6)', () => {
  it('an open deal: the open stages, then Won or Lost, with its stage marked', () => {
    const items = steps('proposal')
    expect(names(items)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won or Lost'])
    expect(names(current(items))).toEqual(['Proposal'])
  })

  it('a new deal is marked at the first step', () => {
    expect(names(current(steps('new')))).toEqual(['New'])
  })

  it('a won deal: the last step reads Won, and is marked', () => {
    const items = steps('won')
    expect(names(items)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won'])
    expect(names(current(items))).toEqual(['Won'])
  })

  it('a lost deal: the last step reads Lost, and is marked', () => {
    const items = steps('lost')
    expect(names(items)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Lost'])
    expect(names(current(items))).toEqual(['Lost'])
  })
})
