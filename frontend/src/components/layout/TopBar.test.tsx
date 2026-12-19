import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Role } from '@/lib/types'
import { jsonResponse, MAYA, renderWithApp, stubApi, testClient } from '@/test/render'
import { TopBar } from './TopBar'

afterEach(() => vi.unstubAllGlobals())

describe('TopBar (common.md, Layout)', () => {
  it('holds the wordmark, the five sections, the search box, then your menu at the right end', async () => {
    stubApi(() => jsonResponse(MAYA))
    renderWithApp(<TopBar />, testClient({ role: 'read_write' }), '/deals')
    const bar = screen.getByRole('banner')
    expect(within(bar).getByRole('link', { name: 'Accountable' })).toHaveAttribute('href', '/')
    const sections = within(bar).getByRole('navigation', { name: 'Sections' })
    expect(
      within(sections)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline'])
    expect(within(sections).getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page')

    const search = within(bar).getByRole('combobox', { name: 'Search' })
    const menu = within(bar).getByRole('button', { name: 'Your menu' })
    expect(sections.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(search.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(menu).toHaveClass('ml-auto')
    expect(await within(menu).findByText('SP')).toBeInTheDocument()
  })

  it('shows admins a sixth link, Users, after Pipeline, marked as current on the Users page', () => {
    renderWithApp(<TopBar />, testClient({ role: 'admin' }), '/admin/users')
    const sections = screen.getByRole('navigation', { name: 'Sections' })
    expect(
      within(sections)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Dashboard', 'Organizations', 'Contacts', 'Deals', 'Pipeline', 'Users'])
    const users = within(sections).getByRole('link', { name: 'Users' })
    expect(users).toHaveAttribute('href', '/admin/users')
    expect(users).toHaveAttribute('aria-current', 'page')
    expect(users).toHaveClass('bg-sea-green')
    expect(within(sections).getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it.each<Role | null>(['read_write', 'read_only', null])('shows no Users link to %s', (role) => {
    stubApi(() => jsonResponse({ ...MAYA, role: 'read_only' }))
    renderWithApp(<TopBar />, testClient({ role }), '/')
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument()
  })

  it('has no mode button: the theme is in your menu', () => {
    stubApi(() => jsonResponse(MAYA))
    renderWithApp(<TopBar />)
    expect(screen.queryByRole('button', { name: /Switch to (dark|light) mode/ })).not.toBeInTheDocument()
  })
})
