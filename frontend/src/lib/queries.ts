// Query keys, hooks for each endpoint, and the changes. After every change, all loaded data is marked
// out of date, so whatever is on screen (the dashboard included) reloads. Who you are (/me) isn't: a
// record changes neither your name nor your role, and a refused change reloads your role itself.

import {
  notifyManager,
  QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'
import { api, ApiError } from './api'
import { ME_KEY } from './me'
import type {
  Activity,
  ActivityInput,
  Contact,
  ContactDetail,
  ContactImpact,
  ContactInput,
  Dashboard,
  Deal,
  DealDetail,
  DealImpact,
  DealInput,
  OrganizationDetail,
  OrganizationImpact,
  OrganizationInput,
  OrganizationListItem,
  TimelinePage,
} from './types'

export type RecordKind = 'organizations' | 'contacts' | 'deals'
export const TIMELINE_PAGE = 50

// Query tells its subscribers about changes on a setTimeout, so that changes made together reach
// React together. `notifyNow` tells them before it returns instead, so a change made in an event
// handler renders in the same commit as the handler's own state changes (see useMoveDeal).
let immediate = 0
notifyManager.setScheduler((callback) => {
  if (immediate > 0) callback()
  else setTimeout(callback, 0)
})

export function notifyNow(change: () => void) {
  immediate += 1
  try {
    notifyManager.batch(change)
  } finally {
    immediate -= 1
  }
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // No retries for answers like 404 or 422: asking again gives the same answer.
        retry: (failures, error) =>
          !(error instanceof ApiError && error.status >= 400 && error.status < 500) && failures < 1,
        refetchOnWindowFocus: true,
        staleTime: 0,
      },
      mutations: { retry: false },
    },
  })
}

export const keys = {
  dashboard: ['dashboard'] as const,
  list: (kind: RecordKind) => [kind] as const,
  record: (kind: RecordKind, id: number) => [kind, id] as const,
  timeline: (kind: RecordKind, id: number) => [kind, id, 'timeline'] as const,
  impact: (kind: RecordKind, id: number) => [kind, id, 'delete-impact'] as const,
}

// ---------- Reading ----------

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>('/dashboard') })
}

export function useOrganizations() {
  return useQuery({
    queryKey: keys.list('organizations'),
    queryFn: () => api.get<OrganizationListItem[]>('/organizations'),
  })
}

export function useContacts() {
  return useQuery({ queryKey: keys.list('contacts'), queryFn: () => api.get<Contact[]>('/contacts') })
}

export function useDeals() {
  return useQuery({ queryKey: keys.list('deals'), queryFn: () => api.get<Deal[]>('/deals') })
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: keys.record('organizations', id),
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
    enabled: Number.isInteger(id),
  })
}

export function useContact(id: number) {
  return useQuery({
    queryKey: keys.record('contacts', id),
    queryFn: () => api.get<ContactDetail>(`/contacts/${id}`),
    enabled: Number.isInteger(id),
  })
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: keys.record('deals', id),
    queryFn: () => api.get<DealDetail>(`/deals/${id}`),
    enabled: Number.isInteger(id),
  })
}

export function useTimeline(kind: RecordKind, id: number) {
  return useInfiniteQuery({
    queryKey: keys.timeline(kind, id),
    queryFn: ({ pageParam }) =>
      api.get<TimelinePage>(`/${kind}/${id}/timeline?limit=${TIMELINE_PAGE}&offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.has_more ? pages.length * TIMELINE_PAGE : undefined),
  })
}

export function useDeleteImpact<T extends OrganizationImpact | ContactImpact | DealImpact>(
  kind: RecordKind,
  id: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: keys.impact(kind, id),
    queryFn: () => api.get<T>(`/${kind}/${id}/delete-impact`),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })
}

// ---------- Changing ----------

const isRecords = (key: QueryKey) => key[0] !== ME_KEY[0]

/** Marks everything loaded as out of date, apart from who you are, so what's on screen reloads. */
export function reloadRecords(client: QueryClient) {
  return client.invalidateQueries({ predicate: (q) => isRecords(q.queryKey) })
}

/** A change that marks everything loaded as out of date once it's saved. */
function useChange<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => reloadRecords(client),
  })
}

export const useCreateOrganization = () =>
  useChange((input: OrganizationInput) => api.post<OrganizationDetail>('/organizations', input))
export const useUpdateOrganization = () =>
  useChange(({ id, input }: { id: number; input: OrganizationInput }) =>
    api.patch<OrganizationDetail>(`/organizations/${id}`, input),
  )

export const useCreateContact = () => useChange((input: ContactInput) => api.post<ContactDetail>('/contacts', input))
export const useUpdateContact = () =>
  useChange(({ id, input }: { id: number; input: ContactInput }) => api.patch<ContactDetail>(`/contacts/${id}`, input))

export const useCreateDeal = () => useChange((input: DealInput) => api.post<DealDetail>('/deals', input))
export const useUpdateDeal = () =>
  useChange(({ id, input }: { id: number; input: Partial<DealInput> }) => api.patch<DealDetail>(`/deals/${id}`, input))

export const useCreateActivity = () => useChange((input: ActivityInput) => api.post<Activity>('/activities', input))
export const useUpdateActivity = () =>
  useChange(({ id, input }: { id: number; input: Partial<ActivityInput> }) =>
    api.patch<Activity>(`/activities/${id}`, input),
  )
export const useDeleteActivity = () => useChange((id: number) => api.delete(`/activities/${id}`))

function belongsTo(key: QueryKey, kind: RecordKind, id: number): boolean {
  return key[0] === kind && key[1] === id
}

/**
 * Deletes a record. Its own queries aren't reloaded (they'd only find it gone, and its page is
 * leaving), and they're dropped once nothing shows them.
 */
export function useDeleteRecord(kind: RecordKind) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.delete(`/${kind}/${id}`),
    onSuccess: (_data, id) => {
      setTimeout(
        () => client.removeQueries({ predicate: (q) => belongsTo(q.queryKey, kind, id), type: 'inactive' }),
        1000,
      )
      return client.invalidateQueries({ predicate: (q) => isRecords(q.queryKey) && !belongsTo(q.queryKey, kind, id) })
    },
  })
}
