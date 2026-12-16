import { describe, expect, it } from 'vitest'
import { appEntryText, timelineLabel } from './timelineLabel'
import type { TimelineEntry } from './types'

const BRIGHTLINE = { id: 7, name: 'Brightline renewal' }
const SARAH = { id: 3, name: 'Sarah Chen' }

function entry(over: Partial<TimelineEntry>): TimelineEntry {
  return {
    key: 'activity-1',
    kind: 'activity',
    id: 1,
    occurred_at: '2026-12-14T09:30:00Z',
    deal: null,
    contact: null,
    activity: null,
    from_stage: null,
    to_stage: null,
    deal_name: null,
    ...over,
  }
}

// What the API sends: an entry on a deal also names its main contact.
const onDeal = entry({ deal: BRIGHTLINE, contact: SARAH })
const onContact = entry({ contact: SARAH })
const stageChange = entry({
  key: 'event-4',
  kind: 'stage_changed',
  id: 4,
  deal: BRIGHTLINE,
  contact: SARAH,
  from_stage: 'proposal',
  to_stage: 'negotiation',
})
const becameCustomer = entry({
  key: 'event-5',
  kind: 'became_customer',
  id: 5,
  contact: SARAH,
  deal_name: 'Brightline renewal',
})

describe('timelineLabel', () => {
  it("has no label for an entry on the page's own record", () => {
    expect(timelineLabel(onDeal, { kind: 'deals', id: 7 })).toBeNull()
    expect(timelineLabel(stageChange, { kind: 'deals', id: 7 })).toBeNull()
    expect(timelineLabel(onContact, { kind: 'contacts', id: 3 })).toBeNull()
    expect(timelineLabel(becameCustomer, { kind: 'contacts', id: 3 })).toBeNull()
  })

  it('labels an entry on a deal "on <deal>" on its contact\'s page, linking to the deal', () => {
    expect(timelineLabel(onDeal, { kind: 'contacts', id: 3 })).toEqual({
      text: 'on Brightline renewal',
      href: '/deals/7',
    })
    expect(timelineLabel(stageChange, { kind: 'contacts', id: 3 })).toEqual({
      text: 'on Brightline renewal',
      href: '/deals/7',
    })
  })

  it("labels entries on an organization's page with their deal, or their contact", () => {
    const org = { kind: 'organizations', id: 2 } as const
    expect(timelineLabel(onDeal, org)).toEqual({ text: 'on Brightline renewal', href: '/deals/7' })
    expect(timelineLabel(onContact, org)).toEqual({ text: 'with Sarah Chen', href: '/contacts/3' })
    expect(timelineLabel(becameCustomer, org)).toEqual({ text: 'with Sarah Chen', href: '/contacts/3' })
  })

  it('labels every entry where there is no record of its own (the dashboard)', () => {
    expect(timelineLabel(onDeal, null)?.text).toBe('on Brightline renewal')
    expect(timelineLabel(onContact, null)?.text).toBe('with Sarah Chen')
  })

  it("labels another deal's or contact's entries on a deal's or contact's page", () => {
    expect(timelineLabel(onDeal, { kind: 'deals', id: 8 })?.text).toBe('on Brightline renewal')
    expect(timelineLabel(onContact, { kind: 'contacts', id: 4 })?.text).toBe('with Sarah Chen')
  })

  it('has no label for an entry that names no record', () => {
    expect(timelineLabel(entry({}), null)).toBeNull()
  })
})

describe('appEntryText', () => {
  it('says what the app recorded', () => {
    expect(appEntryText(stageChange)).toBe('Moved from Proposal to Negotiation')
    expect(appEntryText(becameCustomer)).toBe('Became a customer when Brightline renewal was won')
  })

  it('names no deal for a customer who became one without a deal being won', () => {
    expect(appEntryText({ ...becameCustomer, deal_name: null })).toBe('Became a customer')
  })

  it('has no text of its own for an activity, which shows its description', () => {
    expect(appEntryText(onDeal)).toBe('')
  })
})
