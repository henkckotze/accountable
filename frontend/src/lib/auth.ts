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

/** Why the server ended the session: the token was refused (401), or an admin deleted the person (403). */
export type EndReason = 'ended' | 'removed'

export const END_MESSAGES: Record<EndReason, string> = {
  ended: 'Your session has ended. Sign in again.',
  removed: 'You no longer have access to Accountable. Ask the person who looks after Accountable for your team.',
}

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

let endedByServer: EndReason | null = null

/** The API refused the session, so it ends in this browser too, and the sign-in screen says why: a token
 * it no longer takes (401), or a person an admin has deleted on the Users page (403). */
export async function endSession(reason: EndReason = 'ended'): Promise<void> {
  endedByServer = reason
  await signOut()
}

/** `ended` says why the server ended the session, or is null when the person signed out or never signed in. */
export type SessionState = { signedIn: boolean; ended: EndReason | null }

/** Calls back with the session as it is now, then after each change, in this tab or another. */
export function onSessionChange(listener: (state: SessionState) => void): () => void {
  const { data } = auth().onAuthStateChange((_event, session) => {
    const ended = session ? null : endedByServer
    if (session) endedByServer = null
    listener({ signedIn: Boolean(session), ended })
  })
  return () => data.subscription.unsubscribe()
}
