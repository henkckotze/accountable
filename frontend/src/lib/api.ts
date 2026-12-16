// A small fetch wrapper for /api. Field errors (422), missing records (404) and a blocked delete (409)
// become typed errors; a request that gets no answer becomes ServerDownError.

import type { Ref } from './types'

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

/** No answer, or a server error: the backend may have stopped. */
export class ServerDownError extends ApiError {
  constructor(status = 0) {
    super(status, "Accountable isn't responding")
  }
}

type Listener = () => void
const serverTroubleListeners = new Set<Listener>()

/** Called when a request gets no answer or a 5xx, so the banner can check whether the server is up. */
export function onServerTrouble(listener: Listener): () => void {
  serverTroubleListeners.add(listener)
  return () => serverTroubleListeners.delete(listener)
}

function reportServerTrouble() {
  for (const listener of serverTroubleListeners) listener()
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    reportServerTrouble()
    throw new ServerDownError()
  }
  if (response.status === 204) return undefined as T
  if (response.ok) return (await response.json()) as T

  const data = await response.json().catch(() => ({}))
  if (response.status === 422 && data.errors) throw new FieldErrors(data.errors)
  if (response.status === 404) throw new NotFoundError(data.detail ?? 'Not found')
  if (response.status === 409) throw new BlockedError(data.detail ?? '', data.deals ?? [])
  if (response.status >= 500) {
    reportServerTrouble()
    throw new ServerDownError(response.status)
  }
  throw new ApiError(response.status, data.detail ?? `Request failed (${response.status})`)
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
