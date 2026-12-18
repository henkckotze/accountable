// A stand-in session, as Supabase's client keeps one in local storage. Every unit test starts signed in
// with it (setup.ts), so tests of the rest of the app need no sign-in code.

import { STORAGE_KEY } from '@/lib/auth'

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
