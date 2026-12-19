// Roles (docs/specs/RBAC.md): their names on screen, their badge colours, and what the signed-in person
// may do. Controls a role can't use are hidden, not greyed out. Until /me has loaded, nothing that
// changes a record shows, so a Read only person never sees a control flash up and go.

import { STAGE_COLORS } from './deals'
import { useMe } from './me'
import type { Role } from './types'

export const ROLES: Role[] = ['admin', 'read_write', 'read_only']

export const ROLE_NAMES: Record<Role, string> = {
  admin: 'Admin',
  read_write: 'Read and write',
  read_only: 'Read only',
}

// The brand's three colours, Sea Green, Marigold and Coral, the same tokens the stages use (visual-design.md).
export const ROLE_COLORS: Record<Role, { solid: string; tint: string }> = {
  admin: { solid: STAGE_COLORS.won.solid, tint: STAGE_COLORS.won.tint },
  read_write: { solid: STAGE_COLORS.qualified.solid, tint: STAGE_COLORS.qualified.tint },
  read_only: { solid: STAGE_COLORS.proposal.solid, tint: STAGE_COLORS.proposal.tint },
}

export function canEdit(role: Role | undefined): boolean {
  return role === 'admin' || role === 'read_write'
}

/** True when you may add, edit, delete or move records: Admin and Read and write. */
export function useCanEdit(): boolean {
  return canEdit(useMe().data?.role)
}

/** True when you may manage people on the Users page. */
export function useIsAdmin(): boolean {
  return useMe().data?.role === 'admin'
}
