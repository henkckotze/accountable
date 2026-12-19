import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useParams } from 'react-router'
import { toast, Toaster } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, todayString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { keys } from '@/lib/queries'
import type { Deal, MoveResult, Role } from '@/lib/types'
import { card, layOutBoard, press } from '@/test/board'
import { jsonResponse, makeDeal, renderWithApp, stubApi, testClient, type ApiRequest } from '@/test/render'
import { PipelinePage } from './PipelinePage'

// New: Dock scanners, Fleet tablets. Negotiation: Site network. Won: Brightline renewal, closed last week.
const DEALS: Deal[] = [
  makeDeal(1, 'Dock scanners', { value: 20000 }),
  makeDeal(2, 'Fleet tablets', { value: 30000, position: 1 }),
  makeDeal(3, 'Site network', { stage: 'negotiation', value: 40000, probability: 75 }),
  makeDeal(4, 'Brightline renewal', {
    stage: 'won',
    value: 50000,
    probability: 100,
    close_date: addDays(todayString(), -7),
  }),
]

function DealPage() {
  return <p>Deal {useParams().id}</p>
}

type Answer = (request: ApiRequest) => Response | Promise<Response>

/** The board with the deals already loaded, a server that answers moves with `answerMove`, and its requests. */
function setup({ answerMove, role = 'admin' }: { answerMove?: Answer; role?: Role } = {}) {
  const requests = stubApi((request) => {
    if (request.path.endsWith('/move') && answerMove) return answerMove(request)
    if (request.path === '/deals') return jsonResponse(DEALS)
    return jsonResponse([])
  })
  const client = testClient({ contacts: [], organizations: [], role })
  client.setQueryData(keys.list('deals'), DEALS)
  renderWithApp(
    <>
      <Routes>
        <Route path="/pipeline" element={<PipelinePage />} />
        <Route path="/deals/:id" element={<DealPage />} />
      </Routes>
      <Toaster />
    </>,
    client,
    '/pipeline',
  )
  return requests
}

/** The server's answer to a move: the deal as it was saved, the stage it left, and the customer news. */
function moved(deal: Deal, over: Partial<Deal>, contactBecameCustomer = false): Response {
  const result: MoveResult = {
    deal: { ...deal, ...over },
    from_stage: deal.stage,
    contact_became_customer: contactBecameCustomer,
  }
  return jsonResponse(result)
}

const column = (name: string) => screen.getByRole('region', { name })
/** The figure in the header pill with this label. */
const figure = (label: string) =>
  within(screen.getByLabelText('Open deals')).getByText(label).textContent!.replace(label, '')

/** Picks a card up with the keyboard, moves it one column left or right, and drops it there. */
async function move(name: string, direction: 'ArrowLeft' | 'ArrowRight') {
  const target = card(name)
  act(() => target.focus())
  await press(target, 'Space')
  await press(target, direction)
  await press(card(name), 'Space')
}

beforeEach(() => layOutBoard())
afterEach(() => {
  // Messages outlive the page that showed them: dismissed, they don't show again in the next test.
  toast.dismiss()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PipelinePage', () => {
  it('shows placeholders while the deals load', () => {
    stubApi(() => new Promise<Response>(() => {}))
    renderWithApp(<PipelinePage />)
    expect(screen.getByRole('heading', { name: 'Pipeline' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Open deals')).not.toBeInTheDocument()
  })

  it('offers to try again when the deals could not be loaded', async () => {
    let fail = true
    stubApi(() => (fail ? jsonResponse({ detail: 'Nope' }, 400) : jsonResponse(DEALS)))
    renderWithApp(<PipelinePage />)
    expect(await screen.findByText("Couldn't load the deals.")).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'New' })).toBeInTheDocument()
  })

  it('shows the open value, expected revenue and number of open deals', () => {
    setup()
    expect(figure('Open value')).toBe('$90,000')
    expect(figure('Expected revenue')).toBe('$35,000')
    expect(figure('Open deals')).toBe('3')
  })

  it('New deal opens the deal form at New, and a column’s + at that column’s stage', async () => {
    setup()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'New deal' }))
    const form = screen.getByRole('dialog', { name: 'New deal' })
    expect(within(form).getByRole('radio', { name: 'New' })).toHaveAttribute('aria-checked', 'true')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'New deal in Negotiation' }))
    const atNegotiation = screen.getByRole('dialog', { name: 'New deal' })
    expect(within(atNegotiation).getByRole('radio', { name: 'Negotiation' })).toHaveAttribute('aria-checked', 'true')
  })

  it('a click on a card opens the deal', async () => {
    setup()
    await userEvent.click(card('Site network'))
    expect(await screen.findByText('Deal 3')).toBeInTheDocument()
  })

  it('a moved card and the figures change at once, and the move is saved', async () => {
    let save!: () => void
    const saved = new Promise<void>((resolve) => (save = resolve))
    const requests = setup({
      answerMove: async () => {
        await saved
        return moved(DEALS[0], { stage: 'qualified', probability: 25 })
      },
    })
    await move('Dock scanners', 'ArrowRight')

    expect(within(column('Qualified')).getByRole('button', { name: /^Dock scanners, / })).toHaveTextContent('25%')
    expect(column('New')).toHaveTextContent('Expected $3,000')
    expect(column('Qualified')).toHaveTextContent('Expected $5,000')
    expect(figure('Expected revenue')).toBe('$38,000')
    expect(figure('Open deals')).toBe('3')
    expect(requests).toContainEqual({ method: 'POST', path: '/deals/1/move', body: { stage: 'qualified', index: 0 } })

    await act(async () => save())
    // Once saved, the board reloads from the server.
    await waitFor(() => expect(requests.filter((r) => r.path === '/deals')).toHaveLength(1))
  })

  it('a move that fails to save puts the card back and says so', async () => {
    setup({ answerMove: () => jsonResponse({ detail: 'Nope' }, 400) })
    await move('Dock scanners', 'ArrowRight')
    expect(await screen.findByText("Couldn't move the deal. Try again.")).toBeInTheDocument()
    await waitFor(() =>
      expect(within(column('New')).getByRole('button', { name: /^Dock scanners, / })).toHaveTextContent('10%'),
    )
    expect(figure('Expected revenue')).toBe('$35,000')
  })

  it('a move to Won gives the close date, and says when the main contact became a customer', async () => {
    const today = todayString()
    setup({ answerMove: () => moved(DEALS[2], { stage: 'won', probability: 100, close_date: today }, true) })
    await move('Site network', 'ArrowRight')
    expect(
      await screen.findByText(`Marked as won. Close date set to ${formatDate(today)}. Sarah Chen is now a customer.`),
    ).toBeInTheDocument()
  })

  it('a move to Lost gives the close date', async () => {
    const today = todayString()
    setup({ answerMove: () => moved(DEALS[3], { stage: 'lost', probability: 0, close_date: today }) })
    await move('Brightline renewal', 'ArrowRight')
    expect(await screen.findByText(`Marked as lost. Close date set to ${formatDate(today)}.`)).toBeInTheDocument()
  })

  it('a won deal moved back to an open stage after its close date offers to edit it', async () => {
    setup({ answerMove: () => moved(DEALS[3], { stage: 'negotiation', probability: 75 }) })
    await move('Brightline renewal', 'ArrowLeft')
    expect(
      await screen.findByText('Brightline renewal is open again, and its close date has passed.'),
    ).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Edit deal' }))
    expect(screen.getByRole('dialog', { name: 'Edit deal' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('a move between open stages says nothing', async () => {
    const requests = setup({ answerMove: () => moved(DEALS[0], { stage: 'qualified', probability: 25 }) })
    await move('Dock scanners', 'ArrowRight')
    await waitFor(() => expect(requests.filter((r) => r.path === '/deals')).toHaveLength(1))
    expect(within(screen.getByRole('region', { name: /^Notifications/ })).queryAllByRole('listitem')).toHaveLength(0)
  })

  it('Read only sees the board and its figures, with no New deal and no + in the columns', () => {
    setup({ role: 'read_only' })
    expect(figure('Open deals')).toBe('3')
    expect(within(column('New')).getByRole('button', { name: /^Dock scanners/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New deal/ })).not.toBeInTheDocument()
  })

  it('Read and write sees New deal and the + in each column', () => {
    setup({ role: 'read_write' })
    expect(screen.getByRole('button', { name: 'New deal' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^New deal in/ })).toHaveLength(6)
  })
})
