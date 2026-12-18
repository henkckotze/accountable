import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, MAYA, renderWithApp, stubApi } from '@/test/render'
import { TopBar } from './TopBar'

afterEach(() => vi.unstubAllGlobals())

describe('TopBar (common.md, Layout)', () => {
  it('holds the wordmark, the five sections, the search box, then your menu at the right end', async () => {
    stubApi(() => jsonResponse(MAYA))
    renderWithApp(<TopBar />, undefined, '/deals')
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
    expect(await within(menu).findByText('MO')).toBeInTheDocument()
  })

  it('has no mode button: the theme is in your menu', () => {
    stubApi(() => jsonResponse(MAYA))
    renderWithApp(<TopBar />)
    expect(screen.queryByRole('button', { name: /Switch to (dark|light) mode/ })).not.toBeInTheDocument()
  })
})
