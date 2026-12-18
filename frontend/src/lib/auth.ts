// Signing in, staying signed in and signing out, through Supabase Auth (docs/specs/sign-in.md), with
// Supabase's own client. It keeps the session in local storage, renews it before it expires, and tells
// the app's other tabs when someone signs in or out.

import { AuthClient, isAuthRetryableFetchError } from '@supabase/auth-js'

export const STORAGE_KEY = 'accountable-auth'

export type SignInProblem = 'wrong' | 'offline' | 'too-many'

export const SIGN_IN_MESSAGES: Record<SignInProblem, string> = {
  wrong: 'The email address or password is wrong.',
  offline: "Couldn't reach the sign-in service. Check your internet connection and try again.",
  'too-many': 'Too many attempts. Wait a minute and try again.',
}

export const SESSION_ENDED = 'Your session has ended. Sign in again.'

/** Supabase Auth's address. One that starts with / is on this page's own host, which is how the
 * stand-in for Supabase Auth is reached without leaving the computer. */
export function authUrl(supabaseUrl: string, origin: string): string {
  const base = supabaseUrl.startsWith('/') ? new URL(supabaseUrl, origin).href : supabaseUrl
  return `${base.replace(/\/+$/, '')}/auth/v1`
}

let client: InstanceType<typeof AuthClient> | undefined

function auth(): InstanceType<typeof AuthClient> {
  client ??= new AuthClient({
    url: authUrl(__SUPABASE_URL__, window.location.origin),
    headers: { apikey: __SUPABASE_PUBLISHABLE_KEY__ },
    storageKey: STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  })
  return client
}

/** Signs in, or says what went wrong. */
export async function signIn(email: string, password: string): Promise<SignInProblem | null> {
  const { error } = await auth().signInWithPassword({ email, password })
  if (!error) return null
  if (isAuthRetryableFetchError(error)) return 'offline'
  if (error.status === 429) return 'too-many'
  return 'wrong'
}

/** Signs out of this browser only. Supabase's default would end the person's sessions everywhere. */
export async function signOut(): Promise<void> {
  await auth().signOut({ scope: 'local' })
}

/** The session's access token, renewed first if it's about to expire, or null when signed out. */
export async function accessToken(): Promise<string | null> {
  const { data } = await auth().getSession()
  return data.session?.access_token ?? null
}

let endedByServer = false

/** The API refused the session (401), for example because the person was removed, so it ends in this
 * browser too, and the sign-in screen says why. */
export async function endSession(): Promise<void> {
  endedByServer = true
  await signOut()
}

export type SessionState = { signedIn: boolean; ended: boolean }

/** Calls back with the session as it is now, then after each change, in this tab or another. */
export function onSessionChange(listener: (state: SessionState) => void): () => void {
  const { data } = auth().onAuthStateChange((_event, session) => {
    const ended = !session && endedByServer
    if (session) endedByServer = false
    listener({ signedIn: Boolean(session), ended })
  })
  return () => data.subscription.unsubscribe()
}
