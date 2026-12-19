import { screen } from '@testing-library/react'
import { Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '@/lib/types'
import { renderWithApp, testClient } from '@/test/render'
import { AdminOnly } from './AdminOnly'

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>
}

/** Opens /admin/users signed in with `role`, or before /me has loaded (null). */
function setup(role: Role | null) {
  renderWithApp(
    <>
      <Routes>
        <Route path="/" element={<h1>Dashboard</h1>} />
        <Route
          path="/admin/users"
          element={
            <AdminOnly>
              <h1>Users</h1>
            </AdminOnly>
          }
        />
      </Routes>
      <Where />
    </>,
    testClient({ role }),
    '/admin/users',
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('AdminOnly (RBAC.md, The Users page)', () => {
  it('shows the page to an admin', () => {
    setup('admin')
    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/users')
  })

  it.each<Role>(['read_write', 'read_only'])('takes someone who is %s to the dashboard, at /', (role) => {
    setup(role)
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Users' })).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/)
  })

  it('shows nothing until it knows your role', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    setup(null)
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/users')
  })
})
