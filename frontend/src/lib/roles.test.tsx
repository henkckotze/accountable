import { QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { testClient } from '@/test/render'
import { canEdit, ROLE_NAMES, ROLES, useCanEdit, useIsAdmin } from './roles'
import type { Role } from './types'

/** What the hooks say for someone signed in with `role`, or before /me has loaded (null). */
function hooksFor(role: Role | null) {
  const client = testClient({ role })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(() => ({ canEdit: useCanEdit(), isAdmin: useIsAdmin() }), { wrapper }).result.current
}

describe('roles (RBAC.md)', () => {
  it('names the three roles as the screens show them, most access first', () => {
    expect(ROLES.map((role) => ROLE_NAMES[role])).toEqual(['Admin', 'Read and write', 'Read only'])
  })

  it.each<[Role | null, boolean, boolean]>([
    ['admin', true, true],
    ['read_write', true, false],
    ['read_only', false, false],
    [null, false, false],
  ])('signed in as %s: may change records %s, may manage users %s', (role, edits, manages) => {
    expect(hooksFor(role)).toEqual({ canEdit: edits, isAdmin: manages })
    expect(canEdit(role ?? undefined)).toBe(edits)
  })
})
