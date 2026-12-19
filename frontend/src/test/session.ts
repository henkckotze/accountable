// A stand-in session, as Supabase's client keeps one in local storage. Every unit test starts signed in
// with it (setup.ts), so tests of the rest of the app need no sign-in code. signInWithRole says who you
// are and what your role is, as GET /me would.

import type { QueryClient } from '@tanstack/react-query'
import { STORAGE_KEY } from '@/lib/auth'
import { ME_KEY } from '@/lib/me'
import type { Me, Role } from '@/lib/types'

export const STAND_IN_TOKEN = 'stand-in-access-token'

export function standInSession(token = STAND_IN_TOKEN) {
  return {
    access_token: token,
    refresh_token: 'stand-in-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: 4_102_444_800, // 2100, so it never needs renewing during a test
    user: {
      id: '00000000-0000-4000-a000-000000000001',
      aud: 'authenticated',
      role: 'authenticated',
      email: 'maya@accountable.example',
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: {},
      created_at: '2026-01-05T09:00:00Z',
    },
  }
}

export function signInForTest(token = STAND_IN_TOKEN) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(standInSession(token)))
}

/** The teammate a unit test is signed in as for each role (backend/teammates.py). */
export const SIGNED_IN_AS: Record<Role, Me> = {
  admin: {
    id: '00000000-0000-4000-a000-000000000001',
    email: 'maya@accountable.example',
    name: 'Maya Ortiz',
    role: 'admin',
  },
  read_write: {
    id: '00000000-0000-4000-a000-000000000002',
    email: 'sam@accountable.example',
    name: 'Sam Patel',
    role: 'read_write',
  },
  read_only: {
    id: '00000000-0000-4000-a000-000000000003',
    email: 'priya@accountable.example',
    name: 'Priya Nair',
    role: 'read_only',
  },
}

/** Puts you, with the role, in the query client, as GET /me would. Tests start as Maya, an Admin. */
export function signInWithRole(client: QueryClient, role: Role) {
  client.setQueryData(ME_KEY, SIGNED_IN_AS[role])
}
