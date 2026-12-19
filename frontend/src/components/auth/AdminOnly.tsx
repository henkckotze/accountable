import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useMe } from '@/lib/me'

/**
 * Shows its page to admins only. Anyone else is taken to the dashboard, and the address becomes `/`
 * (RBAC.md, The Users page). Nothing shows until /me has loaded, so no one sees the page flash up.
 */
export function AdminOnly({ children }: { children: ReactNode }) {
  const role = useMe().data?.role
  if (!role) return null
  return role === 'admin' ? children : <Navigate to="/" replace />
}
