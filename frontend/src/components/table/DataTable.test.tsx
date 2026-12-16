import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DataTable, pageNumbers, type Column } from './DataTable'
import { useTableUrlState, type Sort } from './useTableUrlState'

type Person = { id: number; name: string; email: string | null; company: string | null; score: number }

// 312 people: names "Person 001" to "Person 312", every 3rd at Acme, scores going down.
const PEOPLE: Person[] = Array.from({ length: 312 }, (_, i) => ({
  id: i + 1,
  name: `Person ${String(i + 1).padStart(3, '0')}`,
  email: i % 2 ? `p${i + 1}@example.test` : null,
  company: i % 3 === 0 ? 'Acme Supplies' : i % 3 === 1 ? 'Brightline' : null,
  score: 1000 - i,
}))
PEOPLE[4].name = 'sarah CHEN'

const COLUMNS: Column<Person>[] = [
  { id: 'name', header: 'Name', value: (p) => p.name },
  { id: 'company', header: 'Organization', value: (p) => p.company },
  { id: 'score', header: 'Score', value: (p) => p.score, align: 'right' },
]
const DEFAULT_SORT: Sort = { id: 'name', desc: false }

function Where() {
  const location = useLocation()
  return (
    <>
      <output data-testid="path">{location.pathname}</output>
      <output data-testid="address">{location.search}</output>
    </>
  )
}

function People({ data = PEOPLE, emptyState = true }: { data?: Person[]; emptyState?: boolean }) {
  const state = useTableUrlState(DEFAULT_SORT)
  return (
    <>
      <DataTable
        data={data}
        columns={COLUMNS}
        searchText={(p) => [p.name, p.email, p.company].filter(Boolean).join(' ')}
        noun={{ one: 'contact', many: 'contacts' }}
        state={state}
        rowId={(p) => p.id}
        rowHref={(p) => `/contacts/${p.id}`}
        rowLabel={(p) => p.name}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        toolbar={
          <button type="button" onClick={() => state.setStatus('lead')}>
            Leads
          </button>
        }
        empty={emptyState ? <p>No contacts yet.</p> : undefined}
      />
      <Where />
    </>
  )
}

function setup(address = '/contacts', data?: Person[], { emptyState = true } = {}) {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[address]} useTransitions={false}>
      <TooltipProvider>
        <People data={data} emptyState={emptyState} />
      </TooltipProvider>
    </MemoryRouter>,
  )
  return user
}

function names(): string[] {
  const rows = screen.getAllByRole('row').slice(1)
  return rows.map((row) => within(row).getAllByRole('cell')[0].textContent ?? '')
}

const address = () => screen.getByTestId('address').textContent
const path = () => screen.getByTestId('path').textContent

describe('DataTable', () => {
  it('shows 25 rows a page and says which', () => {
    setup()
    expect(names()).toHaveLength(25)
    expect(screen.getByText('1–25 of 312')).toBeInTheDocument()
  })

  it('searches ignoring case and matching any part of the searched fields', async () => {
    const user = setup()
    await user.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'SARAH ch')
    expect(names()).toEqual(['sarah CHEN'])

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'acme sup')
    expect(screen.getByText('1–25 of 104')).toBeInTheDocument()

    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'P20@EXAMPLE')
    expect(names()).toEqual(['Person 020'])
  })

  it('sorts ascending on the first click and descending on the second', async () => {
    const user = setup()
    const heading = screen.getByRole('button', { name: 'Score' })
    await user.click(heading)
    expect(screen.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'ascending')
    expect(names()[0]).toBe('Person 312')

    await user.click(heading)
    expect(screen.getByRole('columnheader', { name: 'Score' })).toHaveAttribute('aria-sort', 'descending')
    expect(names()[0]).toBe('Person 001')
  })

  it('sorts missing values last in both directions', async () => {
    const user = setup()
    const heading = screen.getByRole('button', { name: 'Organization' })
    await user.click(heading)
    await user.click(screen.getByRole('button', { name: 'Page 13' }))
    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .every((row) => within(row).getAllByRole('cell')[1].textContent === ''),
    ).toBe(true)
    await user.click(heading)
    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .every((row) => within(row).getAllByRole('cell')[1].textContent === ''),
    ).toBe(true)
  })

  it('goes back to page 1 when the search changes', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText('26–50 of 312')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'person')
    expect(screen.getByText('1–25 of 311')).toBeInTheDocument()
  })

  it('says when nothing matches', async () => {
    const user = setup()
    await user.type(screen.getByRole('searchbox'), 'acmex')
    expect(screen.getByText("No contacts match 'acmex'")).toBeInTheDocument()
  })

  it('keeps the search, sort, page and filter in the address', async () => {
    const user = setup()
    await user.type(screen.getByRole('searchbox'), 'person')
    await user.click(screen.getByRole('button', { name: 'Score' }))
    await user.click(screen.getByRole('button', { name: 'Score' }))
    await user.click(screen.getByRole('button', { name: 'Page 2' }))
    const params = new URLSearchParams(address() ?? '')
    expect(params.get('q')).toBe('person')
    expect(params.get('sort')).toBe('-score')
    expect(params.get('page')).toBe('2')

    await user.click(screen.getByRole('button', { name: 'Leads' }))
    const filtered = new URLSearchParams(address() ?? '')
    expect(filtered.get('status')).toBe('lead')
    expect(filtered.get('page')).toBeNull() // a new filter starts on page 1
  })

  it('opens on the view the address describes', () => {
    setup('/contacts?q=person&sort=-score&page=3')
    expect(screen.getByRole('searchbox')).toHaveValue('person')
    expect(screen.getByText('51–75 of 311')).toBeInTheDocument()
    expect(names()[0]).toBe('Person 052') // "sarah CHEN" (5) doesn't match, so page 3 starts one later
  })

  it('links each row to its record and labels its buttons', () => {
    setup()
    expect(screen.getByRole('link', { name: 'Person 001' })).toHaveAttribute('href', '/contacts/1')
    expect(screen.getByRole('button', { name: 'Edit Person 001' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Person 001' })).toBeInTheDocument()
  })

  it('opens the record when a row is clicked outside its links and buttons', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', { name: 'Edit Person 002' }))
    expect(path()).toBe('/contacts')
    await user.click(screen.getByRole('cell', { name: '999' }))
    expect(path()).toBe('/contacts/2')
  })

  it("doesn't open the record while text in its row is selected", () => {
    setup()
    const cell = screen.getByRole('cell', { name: '999' })
    window.getSelection()?.selectAllChildren(cell)
    fireEvent.click(cell)
    window.getSelection()?.removeAllRanges()
    expect(path()).toBe('/contacts')
  })

  it('Previous goes back a page, and page 1 is left out of the address', async () => {
    const user = setup('/contacts?page=3')
    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByText('26–50 of 312')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByText('1–25 of 312')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(new URLSearchParams(address() ?? '').get('page')).toBeNull()
  })

  it('leaves the default sort out of the address', async () => {
    const user = setup()
    const heading = screen.getByRole('button', { name: 'Name' })
    await user.click(heading)
    expect(new URLSearchParams(address() ?? '').get('sort')).toBe('-name')
    await user.click(heading)
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
    expect(new URLSearchParams(address() ?? '').get('sort')).toBeNull()
  })

  it('with no records and no empty state of its own, says there are none yet', () => {
    setup('/contacts', [], { emptyState: false })
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Pages' })).not.toBeInTheDocument()
  })

  it('shows the empty state when there are no records', () => {
    setup('/contacts', [])
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})

describe('pageNumbers', () => {
  it('shows the pages around the current one, and the first and last', () => {
    expect(pageNumbers(0, 1)).toEqual([0])
    expect(pageNumbers(0, 13)).toEqual([0, 1, 'gap', 12])
    expect(pageNumbers(6, 13)).toEqual([0, 'gap', 5, 6, 7, 'gap', 12])
    expect(pageNumbers(2, 5)).toEqual([0, 1, 2, 3, 4])
    expect(pageNumbers(3, 13)).toEqual([0, 1, 2, 3, 4, 'gap', 12]) // a gap of one page shows that page
  })
})
