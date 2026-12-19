// The API's shapes (backend/schemas.py). Dates are 'YYYY-MM-DD' strings and times are ISO strings in UTC.

export type Stage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost'
export type ContactStatus = 'lead' | 'qualified' | 'customer'
export type ActivityType = 'note' | 'call' | 'email'
export type Role = 'admin' | 'read_write' | 'read_only'

export interface Ref {
  id: number
  name: string
}

/** Someone who has signed in. `name` is null until they set one in their menu. */
export interface Person {
  id: string
  email: string
  name: string | null
}

/** You, the person signed in (GET /me), with your role. */
export interface Me extends Person {
  role: Role
}

/** A row of the Users page: someone who can use Accountable, or someone added who hasn't signed in yet,
 * whose id is "pending-" and a number. `added_at` is when an admin added them, or their first sign-in. */
export interface User {
  id: string
  email: string
  name: string | null
  role: Role
  signed_in: boolean
  added_at: string
}

export interface NewUserInput {
  email: string
  role: Role
}

/** Who added a single record and who last changed it. Both are null on records from before sign-in. */
export interface WhoAdded {
  created_by: Person | null
  updated_by: Person | null
}

export interface Organization {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface OrganizationListItem extends Organization {
  contact_count: number
  open_deal_count: number
  open_value: number
}

export interface Contact {
  id: number
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization_id: number | null
  organization: Ref | null
  status: ContactStatus
  created_at: string
  updated_at: string
}

export interface Deal {
  id: number
  name: string
  organization_id: number | null
  organization: Ref | null
  main_contact_id: number
  main_contact: Ref
  stage: Stage
  value: number
  probability: number
  close_date: string
  position: number
  created_at: string
  updated_at: string
}

export interface OrganizationDetail extends Organization, WhoAdded {
  contacts: Contact[]
  deals: Deal[]
  open_value: number
  expected_revenue: number
  revenue_won: number
}

export interface ContactDetail extends Contact, WhoAdded {
  deals: Deal[]
}

export type DealDetail = Deal & WhoAdded

export interface Activity {
  id: number
  type: ActivityType
  contact_id: number | null
  deal_id: number | null
  description: string
  occurred_at: string
  follow_up_date: string | null
  follow_up_done: boolean
}

/** An activity on a timeline, with who logged it (null on activities from before sign-in). */
export interface TimelineActivity extends Activity {
  created_by: Person | null
}

export interface TimelineEntry {
  key: string
  kind: 'activity' | 'stage_changed' | 'became_customer'
  id: number
  occurred_at: string
  deal: Ref | null
  contact: Ref | null
  activity: TimelineActivity | null
  from_stage: Stage | null
  to_stage: Stage | null
  deal_name: string | null
}

export interface TimelinePage {
  entries: TimelineEntry[]
  has_more: boolean
}

export interface OrganizationImpact {
  contacts: number
  deals: number
}

export interface ContactImpact {
  activities: number
  blocking_deals: Ref[]
}

export interface DealImpact {
  activities: number
}

export interface MoveResult {
  deal: Deal
  from_stage: Stage
  contact_became_customer: boolean
}

export interface FollowUp {
  id: number
  type: ActivityType
  description: string
  follow_up_date: string
  deal: Ref | null
  contact: Ref | null
}

export interface Dashboard {
  today: string
  months: { month: string; revenue_won: number; won: number; lost: number }[]
  revenue_won: number
  won_count: number
  lost_count: number
  open_by_stage: { stage: Stage; count: number; value: number; expected: number }[]
  open_totals: { count: number; value: number; expected: number }
  funnel: { stage: Stage; value: number }[]
  follow_ups: { overdue: FollowUp[]; due_soon: FollowUp[] }
  recent_activity: TimelineEntry[]
}

// What the forms send.
export interface OrganizationInput {
  name: string
  website: string | null
  industry: string | null
  notes: string | null
}

export interface ContactInput {
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization_id: number | null
  status: ContactStatus
}

export interface DealInput {
  name: string
  main_contact_id: number
  organization_id: number | null
  stage: Stage
  value: number
  probability: number
  close_date: string
}

export interface ActivityInput {
  type: ActivityType
  description: string
  /** Left out: now for a new activity, unchanged for an edit. */
  occurred_at?: string
  follow_up_date: string | null
  follow_up_done?: boolean
  contact_id?: number | null
  deal_id?: number | null
}
