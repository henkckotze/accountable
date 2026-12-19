// A small fetch wrapper for /api. Every request carries the session's token and today's date on this
// device (X-Today). Field errors (422), missing records (404), refusals (403) and conflicts (409) become
// typed errors; a request that gets no answer becomes ServerDownError. A 401 ends the session in the
// browser, and so does a 403 for a person an admin has deleted. A 403 for a role says so and has the
// app reload the person's role (RBAC.md, When a role changes or a person is deleted).

import { toast } from 'sonner'
import { accessToken, endSession } from './auth'
import { todayString } from './dates'
import type { Ref } from './types'

export const ROLE_REFUSED = "Your role doesn't allow this. Ask an admin if you need it."

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** 422: messages keyed by field name, in the forms' words. "_" holds a message for the whole form. */
export class FieldErrors extends ApiError {
  readonly errors: Record<string, string>
  constructor(errors: Record<string, string>) {
    super(422, Object.values(errors)[0] ?? 'Check the form')
    this.errors = errors
  }
}

export class NotFoundError extends ApiError {
  constructor(message: string) {
    super(404, message)
  }
}

/** 409: a contact who is the main contact on deals can't be deleted. */
export class BlockedError extends ApiError {
  readonly deals: Ref[]
  constructor(message: string, deals: Ref[]) {
    super(409, message)
    this.deals = deals
  }
}

/** 409 with a message the person can read, such as "You can't delete yourself." on the Users page. */
export class ConflictError extends ApiError {
  constructor(message: string) {
    super(409, message)
  }
}

/** 403: the person's role doesn't allow it ("role"), or an admin has deleted them ("removed"). */
export class ForbiddenError extends ApiError {
  readonly reason: 'role' | 'removed'
  constructor(reason: 'role' | 'removed') {
    super(403, reason === 'role' ? ROLE_REFUSED : 'You no longer have access to Accountable')
    this.reason = reason
  }
}

/** 401: the session has ended, or there's none. The sign-in screen takes over. */
export class SignedOutError extends ApiError {
  constructor() {
    super(401, 'Sign in to continue')
  }
}

/** No answer, or a server error: the backend may have stopped. */
export class ServerDownError extends ApiError {
  constructor(status = 0) {
    super(status, "Accountable isn't responding")
  }
}

type Listener = () => void
const serverTroubleListeners = new Set<Listener>()
const roleRefusedListeners = new Set<Listener>()

/** Called when the server refuses something the person's role doesn't allow, so the app reloads their role. */
export function onRoleRefused(listener: Listener): () => void {
  roleRefusedListeners.add(listener)
  return () => roleRefusedListeners.delete(listener)
}

/** True for a failure the person has already been told about here: a refusal for their role, which shows
 * its own message, or an ended session, which shows the sign-in screen. A form or a button shows no
 * message of its own for these. */
export function alreadyShown(error: unknown): boolean {
  return error instanceof ForbiddenError || error instanceof SignedOutError
}

/** Called when a request gets no answer or a 5xx, so the banner can check whether the server is up. */
export function onServerTrouble(listener: Listener): () => void {
  serverTroubleListeners.add(listener)
  return () => serverTroubleListeners.delete(listener)
}

function reportServerTrouble() {
  for (const listener of serverTroubleListeners) listener()
}

function headers(token: string, body: unknown): Record<string, string> {
  const sent: Record<string, string> = { Authorization: `Bearer ${token}`, 'X-Today': todayString() }
  if (body !== undefined) sent['Content-Type'] = 'application/json'
  return sent
}

async function send(method: string, path: string, body: unknown): Promise<Response> {
  const token = await accessToken()
  if (!token) throw new SignedOutError()
  try {
    return await fetch(`/api${path}`, {
      method,
      headers: headers(token, body),
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    reportServerTrouble()
    throw new ServerDownError()
  }
}

async function refused(reason: unknown): Promise<ForbiddenError> {
  if (reason === 'removed') {
    await endSession('removed')
    return new ForbiddenError('removed')
  }
  toast.error(ROLE_REFUSED)
  for (const listener of roleRefusedListeners) listener()
  return new ForbiddenError('role')
}

/** The typed error for an answer that isn't OK. A 401 also ends the session in this browser. */
async function failure(response: Response): Promise<ApiError> {
  if (response.status === 401) {
    await endSession()
    return new SignedOutError()
  }
  const data = await response.json().catch(() => ({}))
  if (response.status === 403) return refused(data.reason)
  if (response.status === 422 && data.errors) return new FieldErrors(data.errors)
  if (response.status === 404) return new NotFoundError(data.detail ?? 'Not found')
  // A blocked contact delete lists the deals that block it; any other conflict carries only its message.
  if (response.status === 409 && data.deals) return new BlockedError(data.detail ?? '', data.deals)
  if (response.status === 409) return new ConflictError(data.detail ?? '')
  if (response.status >= 500) {
    reportServerTrouble()
    return new ServerDownError(response.status)
  }
  return new ApiError(response.status, data.detail ?? `Request failed (${response.status})`)
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await send(method, path, body)
  if (response.status === 204) return undefined as T
  if (response.ok) return (await response.json()) as T
  throw await failure(response)
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
}

/** True when the backend answers /api/health. */
export async function serverIsUp(): Promise<boolean> {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' })
    return response.ok
  } catch {
    return false
  }
}
