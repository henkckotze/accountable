import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SearchResults } from '@/lib/search'
import { jsonResponse, renderWithApp, stubApi } from '@/test/render'
import { SearchBox } from './SearchBox'

const NONE = { count: 0, results: [] }

const BRI: SearchResults = {
  organizations: {
    count: 2,
    results: [
      { id: 1, name: 'Brightline Logistics', industry: 'Logistics' },
      { id: 9, name: 'Cambridge Bricks', industry: null },
    ],
  },
  contacts: {
    count: 23,
    results: [
      { id: 3, name: 'Brian Okafor', organization: 'Quillsoft' },
      { id: 4, name: 'Bridget Lowe', organization: null },
      { id: 5, name: 'Brielle Park', organization: 'Fenway Analytics' },
      { id: 6, name: 'Gabriel Stone', organization: 'Harbour Freight' },
      { id: 7, name: 'Sabrina Hale', organization: 'Kestrel Civil' },
    ],
  },
  deals: {
    count: 1,
    results: [{ id: 12, name: 'Brightline renewal', organization: 'Brightline Logistics', stage: 'proposal' }],
  },
}

const CHEN: SearchResults = {
  organizations: NONE,
  contacts: { count: 1, results: [{ id: 21, name: 'Sarah Chen', organization: 'Brightline Logistics' }] },
  deals: NONE,
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function setup(answer: (q: string) => SearchResults = () => BRI) {
  const requests = stubApi(({ path }) => {
    const q = new URLSearchParams(path.split('?')[1]).get('q') ?? ''
    return jsonResponse(answer(q))
  })
  const user = userEvent.setup()
  renderWithApp(
    <>
      <SearchBox />
      <Where />
    </>,
  )
  return { user, requests, box: screen.getByRole('combobox', { name: 'Search' }) }
}

const list = () => screen.getByRole('listbox', { name: 'Search results' })
const where = () => screen.getByTestId('where').textContent

describe('SearchBox (common.md, Search)', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is a box with "Search" as its placeholder, and shows nothing until something is typed', () => {
    const { box, requests } = setup()
    expect(box).toHaveAttribute('placeholder', 'Search')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it('shows the matches from the first character, in three groups with their counts', async () => {
    const { user, box, requests } = setup()
    await user.type(box, 'b')
    const results = within(await screen.findByRole('listbox', { name: 'Search results' }))
    expect(results.getAllByRole('group')).toEqual([
      results.getByRole('group', { name: 'Organizations 2' }),
      results.getByRole('group', { name: 'Contacts 23' }),
      results.getByRole('group', { name: 'Deals 1' }),
    ])
    expect(requests[0].path).toBe('/search?q=b')
  })

  it("shows each result's name and its muted line", async () => {
    const { user, box } = setup()
    await user.type(box, 'bri')
    const options = await within(await screen.findByRole('listbox')).findAllByRole('option')
    const texts = options.map((option) => option.textContent)
    expect(texts).toContain('Brightline LogisticsLogistics')
    expect(texts).toContain('Cambridge Bricks') // no industry, so no muted line
    expect(texts).toContain('Brian OkaforQuillsoft')
    expect(texts).toContain('Bridget Lowe')
    expect(texts).toContain('Brightline renewalBrightline Logistics · Proposal')
  })

  it('leaves out a group with no matches', async () => {
    const { user, box } = setup(() => ({ ...BRI, organizations: NONE }))
    await user.type(box, 'bri')
    await screen.findByRole('listbox')
    expect(within(list()).queryByText('Organizations')).not.toBeInTheDocument()
    expect(within(list()).getByText('Contacts')).toBeInTheDocument()
  })

  it('"Show all 23 contacts" opens the table with the same text, and empties the box', async () => {
    const { user, box } = setup()
    await user.type(box, ' bri ')
    await user.click(await screen.findByRole('option', { name: 'Show all 23 contacts' }))
    expect(where()).toBe('/contacts?q=bri')
    expect(box).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    // Only the group with more than 5 matches has it.
    expect(screen.queryByRole('option', { name: /Show all \d+ (organizations|deals)/ })).not.toBeInTheDocument()
  })

  it('says so when nothing matches', async () => {
    const { user, box } = setup(() => ({ organizations: NONE, contacts: NONE, deals: NONE }))
    await user.type(box, 'acme')
    expect(await screen.findByText("No organizations, contacts or deals match 'acme'")).toBeInTheDocument()
    expect(within(list()).queryAllByRole('option')).toEqual([])
  })

  it('the arrow keys move through the results, and Enter opens one and empties the box', async () => {
    const { user, box } = setup()
    await user.type(box, 'bri')
    await screen.findByRole('option', { name: 'Cambridge Bricks' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(where()).toBe('/organizations/9')
    expect(box).toHaveValue('')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('after choosing one result, Enter on the next search opens its first result', async () => {
    const { user, box } = setup((q) => (q === 'chen' ? CHEN : BRI))
    await user.type(box, 'bri')
    await user.click(await screen.findByRole('option', { name: /Cambridge Bricks/ }))
    expect(where()).toBe('/organizations/9')
    await user.type(box, 'chen')
    await vi.waitFor(() => expect(list()).toHaveAttribute('data-for', 'chen'))
    await user.keyboard('{Enter}')
    expect(where()).toBe('/contacts/21')
  })

  it('clicking a result opens it', async () => {
    const { user, box } = setup()
    await user.type(box, 'bri')
    await user.click(await screen.findByRole('option', { name: /Brightline renewal/ }))
    expect(where()).toBe('/deals/12')
  })

  it('Esc closes the list, and typing opens it again', async () => {
    const { user, box } = setup()
    await user.type(box, 'bri')
    await screen.findByRole('listbox')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box).toHaveValue('bri')
    await user.type(box, 'g')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
  })

  it('closes the list when the focus leaves the box', async () => {
    const { user, box } = setup()
    await user.type(box, 'bri')
    await screen.findByRole('listbox')
    await user.tab()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('says which text the results on screen are for', async () => {
    const { user, box } = setup()
    await user.type(box, ' bri')
    await vi.waitFor(() => expect(list()).toHaveAttribute('data-for', 'bri'))
  })

  it('spaces alone ask for nothing', async () => {
    const { user, box, requests } = setup()
    await user.type(box, '   ')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(requests).toEqual([])
  })

  it('sends the text as it was typed, so % and & reach the server whole', async () => {
    const { user, box, requests } = setup()
    await user.type(box, '5% & co')
    await screen.findByRole('listbox')
    expect(requests.at(-1)?.path).toBe('/search?q=5%25%20%26%20co')
  })
})
