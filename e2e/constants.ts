export const API_PORT = 8100
export const WEB_PORT = 5180
export const TODAY = '2026-12-15'
export const API = `http://127.0.0.1:${API_PORT}/api`
export const APP_HOST = `127.0.0.1:${WEB_PORT}`

/** The backend's stand-in for Supabase Auth (docs/specs/sign-in.md), which the tests sign in through. */
export const STAND_IN_AUTH = `http://127.0.0.1:${API_PORT}/stand-in-auth/auth/v1`
export const PASSWORD = 'stand-in'

export type Teammate = { id: string; email: string; name: string | null }

// The made-up teammates (backend/teammates.py). Jordan hasn't set a name.
export const MAYA: Teammate = {
  id: '00000000-0000-4000-a000-000000000001',
  email: 'maya@accountable.example',
  name: 'Maya Ortiz',
}
export const SAM: Teammate = {
  id: '00000000-0000-4000-a000-000000000002',
  email: 'sam@accountable.example',
  name: 'Sam Patel',
}
export const PRIYA: Teammate = {
  id: '00000000-0000-4000-a000-000000000003',
  email: 'priya@accountable.example',
  name: 'Priya Nair',
}
export const JORDAN: Teammate = {
  id: '00000000-0000-4000-a000-000000000004',
  email: 'jordan@accountable.example',
  name: null,
}
