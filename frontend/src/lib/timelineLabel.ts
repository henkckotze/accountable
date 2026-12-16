// Timeline entries (spec 3, Timelines): which record an entry belongs to, its label on a given page,
// and the text of the entries the app records itself.

import { STAGE_NAMES } from './deals'
import type { RecordKind } from './queries'
import type { TimelineEntry } from './types'

/** The page a timeline is shown on, or null for one with no record of its own (the dashboard). */
export type TimelinePlace = { kind: RecordKind; id: number } | null

export type EntryLabel = { text: string; href: string }

/**
 * "on Brightline renewal" or "with Sarah Chen", linking to that record, when the entry belongs to a
 * record other than the page's own; null when it's the page's own. An entry belongs to its deal
 * if it has one (the API also names the deal's main contact), and otherwise to its contact.
 */
export function timelineLabel(entry: TimelineEntry, place: TimelinePlace): EntryLabel | null {
  if (entry.deal) {
    if (place?.kind === 'deals' && place.id === entry.deal.id) return null
    return { text: `on ${entry.deal.name}`, href: `/deals/${entry.deal.id}` }
  }
  if (entry.contact) {
    if (place?.kind === 'contacts' && place.id === entry.contact.id) return null
    return { text: `with ${entry.contact.name}`, href: `/contacts/${entry.contact.id}` }
  }
  return null
}

/** The text of an entry the app recorded: a stage change or a new customer. */
export function appEntryText(entry: TimelineEntry): string {
  if (entry.kind === 'stage_changed' && entry.from_stage && entry.to_stage) {
    return `Moved from ${STAGE_NAMES[entry.from_stage]} to ${STAGE_NAMES[entry.to_stage]}`
  }
  if (entry.kind === 'became_customer') {
    return entry.deal_name ? `Became a customer when ${entry.deal_name} was won` : 'Became a customer'
  }
  return ''
}
