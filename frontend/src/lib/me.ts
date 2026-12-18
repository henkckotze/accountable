// You, the person signed in (common.md, Your menu): who you are, and setting your name.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import type { Person } from './types'

export const ME_KEY = ['me'] as const

export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: () => api.get<Person>('/me'), staleTime: Infinity })
}

/** Sets your name, then reloads everything loaded, so the new name shows on every record you added. */
export function useSetName() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (name: string) => api.patch<Person>('/me', { name }),
    onSuccess: (me) => {
      client.setQueryData(ME_KEY, me)
      return client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] })
    },
  })
}
