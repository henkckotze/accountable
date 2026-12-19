import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildColumns } from '@/lib/board'
import type { Deal } from '@/lib/types'
import { announcement, card, layOutBoard, press, scrollCard } from '@/test/board'
import { makeDeal, renderWithApp } from '@/test/render'
import { Board } from './Board'

const TODAY = '2026-12-15'

// New: Dock scanners, Fleet tablets. Qualified: Site network. Proposal and Negotiation: empty.
// Won: Brightline renewal. Lost: Office move.
const DEALS: Deal[] = [
  makeDeal(1, 'Dock scanners', {
    value: 20000,
    organization: { id: 1, name: 'Brightline Logistics' },
    organization_id: 1,
    close_date: '2026-12-01',
  }),
  makeDeal(2, 'Fleet tablets', { value: 30000, position: 1 }),
  makeDeal(3, 'Site network', { stage: 'qualified', value: 40000, probability: 25 }),
  makeDeal(4, 'Brightline renewal', { stage: 'won', value: 50000, probability: 100, close_date: '2026-11-02' }),
  makeDeal(5, 'Office move', { stage: 'lost', value: 5000, probability: 0, close_date: '2026-10-01' }),
]

function setup(deals = DEALS, { readOnly = false } = {}) {
  const onMove = vi.fn()
  const onAdd = vi.fn()
  const onOpen = vi.fn()
  renderWithApp(
    <Board
      deals={deals}
      columns={buildColumns(deals)}
      today={TODAY}
      readOnly={readOnly}
      onMove={onMove}
      onAdd={onAdd}
      onOpen={onOpen}
    />,
  )
  return { onMove, onAdd, onOpen }
}

const column = (name: string) => screen.getByRole('region', { name })
const cardNames = (name: string) =>
  within(column(name))
    .queryAllByRole('button', { name: /, \$/ })
    .map((element) => element.getAttribute('aria-label')!.replace(/, \$.*$/, ''))

/** Focuses a card and picks it up with Space. */
async function pickUp(name: string): Promise<HTMLElement> {
  const target = card(name)
  act(() => target.focus())
  await press(target, 'Space')
  return target
}

beforeEach(() => layOutBoard())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Board', () => {
  it('shows a column for each stage, with its count, value and expected revenue', () => {
    setup()
    const regions = screen.getAllByRole('region')
    expect(regions.map((region) => within(region).getByRole('heading').textContent)).toEqual([
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ])
    const fresh = within(column('New'))
    expect(fresh.getByText('2')).toBeInTheDocument()
    expect(fresh.getByText('$50,000')).toBeInTheDocument()
    expect(column('New')).toHaveTextContent('Expected $5,000')
    expect(column('Proposal')).toHaveTextContent('Expected $0')
    expect(column('Won')).toHaveTextContent('All deals won')
    expect(column('Won')).not.toHaveTextContent('Expected')
    expect(column('Lost')).toHaveTextContent('All deals lost')
  })

  it('shows each card with its value, probability, name, organization, main contact and close date', () => {
    setup()
    expect(cardNames('New')).toEqual(['Dock scanners', 'Fleet tablets'])
    const scanners = card('Dock scanners')
    expect(scanners).toHaveTextContent('$20,000')
    expect(scanners).toHaveTextContent('10%')
    expect(scanners).toHaveTextContent('Brightline Logistics')
    expect(scanners).toHaveTextContent('Sarah Chen')
    expect(scanners).toHaveTextContent('1 Dec 2026')
    expect(card('Fleet tablets')).toHaveTextContent('No organization')
  })

  it('marks a late card, but not a won one with a past close date', () => {
    setup()
    expect(card('Dock scanners')).toHaveTextContent('Late')
    expect(card('Fleet tablets')).not.toHaveTextContent('Late')
    expect(card('Brightline renewal')).not.toHaveTextContent('Late')
  })

  it('the + in a column adds a deal at that stage', async () => {
    const { onAdd } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'New deal in Proposal' }))
    expect(onAdd).toHaveBeenCalledWith('proposal')
  })

  it('a click or Enter on a card opens its deal', async () => {
    const { onOpen } = setup()
    await userEvent.click(card('Site network'))
    expect(onOpen).toHaveBeenCalledWith(3)
    const tablets = card('Fleet tablets')
    act(() => tablets.focus())
    await press(tablets, 'Enter')
    expect(onOpen).toHaveBeenLastCalledWith(2)
  })

  it('shows every card of a long column', async () => {
    const many = Array.from({ length: 40 }, (_, i) => makeDeal(i + 1, `Deal ${i + 1}`, { position: i }))
    setup(many)
    await waitFor(() => expect(cardNames('New')).toHaveLength(40))
    expect(cardNames('New').at(-1)).toBe('Deal 40')
  })

  it('the keyboard focus goes through the cards column by column', async () => {
    setup()
    const user = userEvent.setup()
    act(() => card('Dock scanners').focus())
    await user.tab()
    expect(card('Fleet tablets')).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'New deal in Qualified' })).toHaveFocus()
    await user.tab()
    expect(card('Site network')).toHaveFocus()
  })

  describe('with the keyboard', () => {
    it('Space picks a card up, the arrows move it, and Space drops it', async () => {
      const { onMove } = setup()
      const scanners = await pickUp('Dock scanners')
      expect(announcement()).toBe('Picked up Dock scanners in New, place 1 of 2.')
      expect(scanners).toHaveAttribute('aria-pressed', 'true')

      await press(scanners, 'ArrowDown')
      expect(announcement()).toBe('Dock scanners is over in New, place 2 of 2.')
      await press(scanners, 'Space')
      expect(announcement()).toBe('Dropped Dock scanners in New, place 2 of 2.')
      expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: 'new', index: 1 })
      expect(scanners).not.toHaveAttribute('aria-pressed')
    })

    it('moves a card into the next column, among its cards', async () => {
      const { onMove } = setup()
      const tablets = await pickUp('Fleet tablets')
      await press(tablets, 'ArrowRight')
      expect(announcement()).toBe('Fleet tablets is over in Qualified, place 1 of 2.')
      // While it's held, the card shows in the column it's over.
      expect(cardNames('Qualified')).toEqual(['Fleet tablets', 'Site network'])
      expect(cardNames('New')).toEqual(['Dock scanners'])
      await press(card('Fleet tablets'), 'Space')
      expect(announcement()).toBe('Dropped Fleet tablets in Qualified, place 1 of 2.')
      expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: 'qualified', index: 0 })
    })

    it('moves a card into an empty column', async () => {
      const { onMove } = setup()
      const network = await pickUp('Site network')
      await press(network, 'ArrowRight')
      expect(announcement()).toBe('Site network is over in Proposal, place 1 of 1.')
      await press(card('Site network'), 'Space')
      expect(onMove).toHaveBeenCalledWith({ dealId: 3, stage: 'proposal', index: 0 })
      expect(announcement()).toBe('Dropped Site network in Proposal, place 1 of 1.')
    })

    it('a card taken to another column and brought back goes where it is dropped', async () => {
      const { onMove } = setup()
      const tablets = await pickUp('Fleet tablets')
      await press(tablets, 'ArrowRight')
      expect(cardNames('Qualified')).toContain('Fleet tablets')
      await press(card('Fleet tablets'), 'ArrowLeft')
      expect(announcement()).toBe('Fleet tablets is over in New, place 1 of 2.')
      expect(cardNames('New')).toEqual(['Fleet tablets', 'Dock scanners'])
      await press(card('Fleet tablets'), 'Space')
      expect(announcement()).toBe('Dropped Fleet tablets in New, place 1 of 2.')
      expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: 'new', index: 0 })
    })

    it('Escape puts the card back', async () => {
      const { onMove } = setup()
      const scanners = await pickUp('Dock scanners')
      await press(scanners, 'ArrowRight')
      await press(card('Dock scanners'), 'Escape')
      expect(announcement()).toBe("Moving Dock scanners was cancelled. It's back where it was.")
      expect(cardNames('New')).toEqual(['Dock scanners', 'Fleet tablets'])
      expect(onMove).not.toHaveBeenCalled()
    })

    it('dropping a card where it was picked up moves nothing', async () => {
      const { onMove, onOpen } = setup()
      const scanners = await pickUp('Dock scanners')
      await press(scanners, 'Space')
      expect(announcement()).toBe('Dropped Dock scanners in New, place 1 of 2.')
      expect(onMove).not.toHaveBeenCalled()
      expect(onOpen).not.toHaveBeenCalled()
    })

    it('a held card stays held when its column scrolls it out of view', async () => {
      const { onMove } = setup()
      const scanners = await pickUp('Dock scanners')
      scrollCard(scanners, false)
      expect(scanners).toHaveAttribute('aria-pressed', 'true')
      expect(announcement()).toBe('Picked up Dock scanners in New, place 1 of 2.')
      await press(scanners, 'ArrowDown')
      expect(announcement()).toBe('Dock scanners is over in New, place 2 of 2.')
      await press(scanners, 'Space')
      expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: 'new', index: 1 })
    })

    it('Enter while a card is held drops it rather than opening the deal', async () => {
      const { onOpen } = setup()
      const scanners = await pickUp('Dock scanners')
      await press(scanners, 'Enter')
      expect(onOpen).not.toHaveBeenCalled()
    })
  })

  describe('with the mouse', () => {
    /**
     * Sends a pointer event to the element under the pointer, as a browser would. After a press, the
     * browser focuses the card.
     */
    async function pointer(type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, x: number, y: number) {
      fireEvent[type](target, { clientX: x, clientY: y, isPrimary: true, button: 0, pointerId: 1 })
      if (type === 'pointerDown') act(() => target.closest<HTMLElement>('[tabindex]')?.focus())
      await act(async () => {})
    }

    // Fleet tablets' middle is at (110, 345). Site network, Qualified's only card, spans 200 to 290 down.
    async function pickUpTablets() {
      const tablets = card('Fleet tablets')
      await pointer('pointerMove', tablets, 110, 345)
      await pointer('pointerDown', tablets, 110, 345)
      await pointer('pointerMove', tablets, 110, 355)
      expect(announcement()).toBe('Picked up Fleet tablets in New, place 2 of 2.')
      fireEvent.pointerLeave(column('New'))
    }

    it('drags a card onto a card in another column: it takes that card’s place', async () => {
      const { onMove, onOpen } = setup()
      await pickUpTablets()
      await pointer('pointerMove', card('Site network'), 350, 230)
      await pointer('pointerMove', card('Site network'), 350, 231)
      expect(announcement()).toBe('Fleet tablets is over in Qualified, place 1 of 2.')
      expect(cardNames('Qualified')).toEqual(['Fleet tablets', 'Site network'])
      await pointer('pointerUp', card('Site network'), 350, 231)
      expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: 'qualified', index: 0 })
      expect(onOpen).not.toHaveBeenCalled()
    })

    it('drags a card below the last card of another column: it goes to the bottom', async () => {
      const { onMove } = setup()
      await pickUpTablets()
      await pointer('pointerMove', column('Qualified'), 350, 330)
      expect(cardNames('Qualified')).toEqual(['Site network', 'Fleet tablets'])
      // Well below the last card, in the column's empty space.
      await pointer('pointerMove', column('Qualified'), 350, 600)
      await pointer('pointerMove', column('Qualified'), 350, 601)
      expect(announcement()).toBe('Fleet tablets is over in Qualified, place 2 of 2.')
      await pointer('pointerUp', column('Qualified'), 350, 601)
      expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: 'qualified', index: 1 })
    })

    it('drags a card out of its column and back, below the card that was under it: it goes below', async () => {
      const { onMove } = setup()
      const scanners = card('Dock scanners')
      await pointer('pointerMove', scanners, 110, 245)
      await pointer('pointerDown', scanners, 110, 245)
      await pointer('pointerMove', scanners, 110, 255)
      await pointer('pointerMove', card('Site network'), 350, 230)
      await pointer('pointerMove', card('Site network'), 350, 231)
      expect(cardNames('New')).toEqual(['Fleet tablets'])
      await pointer('pointerMove', column('New'), 110, 420)
      expect(announcement()).toBe('Dock scanners is over in New, place 2 of 2.')
      await pointer('pointerUp', column('New'), 110, 420)
      expect(onMove).toHaveBeenCalledWith({ dealId: 1, stage: 'new', index: 1 })
    })

    it('a card let go off the board lands where it was last over', async () => {
      const { onMove } = setup()
      await pickUpTablets()
      await pointer('pointerMove', card('Site network'), 350, 230)
      await pointer('pointerMove', card('Site network'), 350, 231)
      await pointer('pointerMove', document.body, 350, 2000)
      await pointer('pointerUp', document.body, 350, 2000)
      expect(onMove).toHaveBeenCalledWith({ dealId: 2, stage: 'qualified', index: 0 })
    })

    it('a press on a card starts a drag before the pointer has moved in its column', async () => {
      setup()
      // On its way to Site network, the pointer passes over the New column.
      await pointer('pointerMove', card('Fleet tablets'), 230, 345)
      fireEvent.pointerLeave(column('New'))
      const network = card('Site network')
      await pointer('pointerDown', network, 350, 245)
      await pointer('pointerMove', network, 350, 255)
      expect(announcement()).toBe('Picked up Site network in Qualified, place 1 of 1.')
    })

    it('letting go where the card was picked up moves nothing', async () => {
      const { onMove } = setup()
      await pickUpTablets()
      await pointer('pointerUp', card('Fleet tablets'), 110, 355)
      expect(onMove).not.toHaveBeenCalled()
    })

    it('on a read-only board, a card pressed and dragged to another column stays where it is', async () => {
      const { onMove } = setup(DEALS, { readOnly: true })
      const tablets = card('Fleet tablets')
      await pointer('pointerMove', tablets, 110, 345)
      await pointer('pointerDown', tablets, 110, 345)
      await pointer('pointerMove', tablets, 110, 355)
      await pointer('pointerMove', card('Site network'), 350, 230)
      await pointer('pointerUp', card('Site network'), 350, 230)
      expect(announcement()).toBe('')
      expect(cardNames('New')).toEqual(['Dock scanners', 'Fleet tablets'])
      expect(onMove).not.toHaveBeenCalled()
    })
  })

  describe('for Read only (RBAC.md, What each role sees)', () => {
    it('has no + in any column', () => {
      setup(DEALS, { readOnly: true })
      expect(screen.queryByRole('button', { name: /^New deal in/ })).not.toBeInTheDocument()
      expect(cardNames('New')).toEqual(['Dock scanners', 'Fleet tablets'])
    })

    it('a card says nothing about moving it, and Space picks nothing up', async () => {
      const { onMove } = setup(DEALS, { readOnly: true })
      const scanners = card('Dock scanners')
      expect(scanners).not.toHaveAttribute('aria-roledescription')
      expect(scanners).not.toHaveAccessibleDescription()
      act(() => scanners.focus())
      await press(scanners, 'Space')
      await press(scanners, 'ArrowDown')
      await press(scanners, 'Space')
      expect(scanners).not.toHaveAttribute('aria-pressed')
      expect(announcement()).toBe('')
      expect(onMove).not.toHaveBeenCalled()
    })

    it('a click or Enter on a card still opens its deal', async () => {
      const { onOpen } = setup(DEALS, { readOnly: true })
      await userEvent.click(card('Site network'))
      expect(onOpen).toHaveBeenCalledWith(3)
      const tablets = card('Fleet tablets')
      act(() => tablets.focus())
      await press(tablets, 'Enter')
      expect(onOpen).toHaveBeenLastCalledWith(2)
    })
  })
})
