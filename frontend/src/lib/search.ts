// The top bar's search (common.md, Search): the API's answer, and the query that asks for it.

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { Stage } from './types'

export interface OrganizationFound {
  id: number
  name: string
  industry: string | null
}

export interface ContactFound {
  id: number
  name: string
  organization: string | null
}

export interface DealFound {
  id: number
  name: string
  organization: string | null
  stage: Stage
}

/** How many names match, and the first few, in the order the list shows them. */
export interface Found<T> {
  count: number
  results: T[]
}

export interface SearchResults {
  organizations: Found<OrganizationFound>
  contacts: Found<ContactFound>
  deals: Found<DealFound>
}

/** The results, with the text they're for: while the next answer loads, the last one is still shown. */
export type SearchAnswer = SearchResults & { q: string }

/** The text the server matches: spaces at either end make no difference. */
export function searchText(typed: string): string {
  return typed.trim()
}

/** The matches for the typed text. While the next answer loads, the last one stays on screen. */
export function useSearch(typed: string) {
  const q = searchText(typed)
  return useQuery({
    queryKey: ['search', q],
    queryFn: async (): Promise<SearchAnswer> => ({
      ...(await api.get<SearchResults>(`/search?q=${encodeURIComponent(q)}`)),
      q,
    }),
    enabled: q !== '',
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  })
}
