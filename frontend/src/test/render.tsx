// Renders a part of the app with the router, a query client already holding the given data, and
// tooltips, without asking the server for anything. You're signed in as Maya, an Admin, unless the test
// gives another role, or none, so that it asks the server for /me itself.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { keys, type RecordKind } from '@/lib/queries'
import { signInWithRole } from './session'
import type {
  Contact,
  Dashboard,
  Deal,
  OrganizationListItem,
  Person,
  Role,
  TimelineActivity,
  TimelineEntry,
  WhoAdded,
} from '@/lib/types'

export function testClient(
  data: { contacts?: Contact[]; organizations?: OrganizationListItem[]; role?: Role | null } = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false }, mutations: { retry: false } },
  })
  const role = data.role === undefined ? 'admin' : data.role
  if (role) signInWithRole(client, role)
  if (data.contacts) client.setQueryData(['contacts'], data.contacts)
  if (data.organizations) client.setQueryData(['organizations'], data.organizations)
  return client
}

export function renderWithApp(ui: ReactNode, client = testClient(), address = '/') {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]} useTransitions={false}>
        <TooltipProvider>{ui}</TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const STAMP = '2026-01-01T09:00:00Z'

// Two of the sample data's teammates (backend/teammates.py), and one who hasn't set a name.
export const MAYA: Person = {
  id: '00000000-0000-4000-a000-000000000001',
  email: 'maya@accountable.example',
  name: 'Maya Ortiz',
}
export const SAM: Person = {
  id: '00000000-0000-4000-a000-000000000002',
  email: 'sam@accountable.example',
  name: 'Sam Patel',
}
export const JORDAN: Person = {
  id: '00000000-0000-4000-a000-000000000004',
  email: 'jordan@accountable.example',
  name: null,
}

/** Added by Maya and never changed, unless `over` says otherwise. */
export function addedBy(over: Partial<WhoAdded> = {}): WhoAdded {
  return { created_by: MAYA, updated_by: MAYA, ...over }
}

export function makeOrganization(id: number, name: string): OrganizationListItem {
  return {
    id,
    name,
    website: null,
    industry: 'Logistics',
    notes: null,
    created_at: STAMP,
    updated_at: STAMP,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
  }
}

export function makeContact(id: number, name: string, organization: { id: number; name: string } | null): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: null,
    organization_id: organization?.id ?? null,
    organization,
    status: 'lead',
    created_at: STAMP,
    updated_at: STAMP,
  }
}

/** The dashboard on 15 Dec 2026 with nothing to show: the 12 months of 2026, all empty. */
export function makeDashboard(over: Partial<Dashboard> = {}): Dashboard {
  return {
    today: '2026-12-15',
    months: Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, '0')}`,
      revenue_won: 0,
      won: 0,
      lost: 0,
    })),
    revenue_won: 0,
    won_count: 0,
    lost_count: 0,
    open_by_stage: [],
    open_totals: { count: 0, value: 0, expected: 0 },
    funnel: [],
    follow_ups: { overdue: [], due_soon: [] },
    recent_activity: [],
    ...over,
  }
}

/** A note with no follow-up, logged by Maya on nothing until `over` says which contact or deal. */
export function makeActivity(id: number, over: Partial<TimelineActivity> = {}): TimelineActivity {
  return {
    created_by: MAYA,
    id,
    type: 'note',
    contact_id: null,
    deal_id: null,
    description: 'Talked through the renewal terms',
    occurred_at: STAMP,
    follow_up_date: null,
    follow_up_done: false,
    ...over,
  }
}

/** A timeline entry of the given kind, belonging to no record until `over` says which. */
export function makeTimelineEntry(
  kind: TimelineEntry['kind'],
  id: number,
  over: Partial<TimelineEntry> = {},
): TimelineEntry {
  return {
    key: `${kind}-${id}`,
    kind,
    id,
    occurred_at: over.activity?.occurred_at ?? STAMP,
    deal: null,
    contact: null,
    activity: null,
    from_stage: null,
    to_stage: null,
    deal_name: null,
    ...over,
  }
}

export type ApiRequest = { method: string; path: string; body: unknown }

/**
 * Answers each request to the API with `answer`, and returns the list of requests as they're sent,
 * with their paths after /api. Undo it with vi.unstubAllGlobals().
 */
export function stubApi(answer: (request: ApiRequest) => Response | Promise<Response>): ApiRequest[] {
  const requests: ApiRequest[] = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body))
    const request = { method: init.method ?? 'GET', path: url.replace(/^\/api/, ''), body }
    requests.push(request)
    return answer(request)
  })
  return requests
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** A new deal for Sarah Chen, with no organization, closing on 29 Jan 2027 until `over` says otherwise. */
export function makeDeal(id: number, name: string, over: Partial<Deal> = {}): Deal {
  return {
    id,
    name,
    organization_id: null,
    organization: null,
    main_contact_id: 1,
    main_contact: { id: 1, name: 'Sarah Chen' },
    stage: 'new',
    value: 10000,
    probability: 10,
    close_date: '2027-01-29',
    position: 0,
    created_at: STAMP,
    updated_at: STAMP,
    ...over,
  }
}

/** Puts a record's timeline, all on one page, in the query client, so it shows without asking the server. */
export function seedTimeline(client: QueryClient, kind: RecordKind, id: number, entries: TimelineEntry[] = []) {
  client.setQueryData(keys.timeline(kind, id), { pages: [{ entries, has_more: false }], pageParams: [0] })
}
