// The pipeline board in jsdom, which lays nothing out and has no IntersectionObserver. dnd-kit finds
// where a card can go from where things are on screen, so this lays the board out as it looks: six
// columns side by side, each card below the one before, and the lifted card where it was picked up.

import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { STAGES } from '@/lib/deals'
import type { Stage } from '@/lib/types'

const COLUMN_WIDTH = 220
const COLUMN_STEP = 240
const BODY_TOP = 180
const BODY_HEIGHT = 700
const FIRST_CARD_TOP = 200
const CARD_STEP = 100
const CARD_HEIGHT = 90

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }
}

/** The lifted card (dnd-kit's DragOverlay) is placed with fixed positioning, in its inline style. */
function fixedAncestor(element: Element): HTMLElement | null {
  let current: HTMLElement | null = element as HTMLElement
  while (current && current.style?.position !== 'fixed') current = current.parentElement
  return current
}

function rectOf(element: Element): DOMRect {
  const fixed = fixedAncestor(element)
  if (fixed) {
    const { left, top, width, height } = fixed.style
    return rect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height))
  }
  const column = element.closest<HTMLElement>('section[data-stage]')
  if (!column) return rect(0, 0, window.innerWidth, window.innerHeight)
  const left = STAGES.indexOf(column.dataset.stage as Stage) * COLUMN_STEP
  const card = element.closest('[data-deal-id]')
  if (!card) return rect(left, BODY_TOP, COLUMN_WIDTH, BODY_HEIGHT)
  const index = [...column.querySelectorAll('[data-deal-id]')].indexOf(card)
  return rect(left, FIRST_CARD_TOP + index * CARD_STEP, COLUMN_WIDTH, CARD_HEIGHT)
}

const observers = new Set<CardsInView>()

/** Sees every card as in view when it starts watching it, as on a board with only a few cards in each column. */
class CardsInView {
  private readonly callback: IntersectionObserverCallback
  readonly targets = new Set<Element>()

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    observers.add(this)
  }

  observe(target: Element) {
    this.targets.add(target)
    this.report(target, true)
  }

  unobserve(target: Element) {
    this.targets.delete(target)
  }

  disconnect() {
    this.targets.clear()
    observers.delete(this)
  }

  report(target: Element, isIntersecting: boolean) {
    const entry = { target, isIntersecting } as IntersectionObserverEntry
    this.callback([entry], this as unknown as IntersectionObserver)
  }
}

/** Tells the board that a card has scrolled out of view, or back into it. */
export function scrollCard(target: Element, inView: boolean) {
  act(() => {
    for (const observer of observers) if (observer.targets.has(target)) observer.report(target, inView)
  })
}

/** Lays the board out and sees every card as in view. Undo it with vi.restoreAllMocks() and vi.unstubAllGlobals(). */
export function layOutBoard() {
  vi.stubGlobal('IntersectionObserver', CardsInView)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return rectOf(this)
  })
}

/** A card, found by its deal's name (its label is "name, value"). */
export function card(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${name}, `) })
}

/**
 * Presses a key on the focused card, as dnd-kit's keyboard sensor hears it, then lets the board catch
 * up: the sensor starts listening for the next key a moment after a card is picked up.
 */
export async function press(
  target: HTMLElement,
  code: 'Space' | 'Enter' | 'Escape' | 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight',
) {
  const key = code === 'Space' ? ' ' : code
  fireEvent.keyDown(target, { key, code })
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
}

/** What dnd-kit last told screen readers. */
export function announcement(): string {
  return screen.getByRole('status').textContent ?? ''
}
