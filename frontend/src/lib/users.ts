// The Users page's data (RBAC.md, The Users page): the list, and adding, changing and deleting a user.
// Each change reloads the list and who you are, because the role that changed may be your own: an
// admin who's no longer one is then taken to the dashboard (AdminOnly).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { ME_KEY } from './me'
import type { NewUserInput, Role, User } from './types'

export const USERS_KEY = ['users'] as const

export function useUsers() {
  return useQuery({ queryKey: USERS_KEY, queryFn: () => api.get<User[]>('/users') })
}

function useUserChange<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () =>
      Promise.all([client.invalidateQueries({ queryKey: USERS_KEY }), client.invalidateQueries({ queryKey: ME_KEY })]),
  })
}

export const useAddUser = () => useUserChange((input: NewUserInput) => api.post<User>('/users', input))

export const useChangeRole = () =>
  useUserChange(({ id, role }: { id: string; role: Role }) => api.patch<User>(`/users/${id}`, { role }))

export const useDeleteUser = () => useUserChange((id: string) => api.delete(`/users/${id}`))
