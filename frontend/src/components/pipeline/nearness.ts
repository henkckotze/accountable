// Which cards are near the visible part of their column. In a column in play, only those are made
// sortable, so a column of 400 cards does the work of about 20 when the pointer enters it, and when
// a card is dropped in it. Every card stays on the page.

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'

type Listener = (near: boolean) => void

/** Watches one column's cards with one IntersectionObserver, a screen above and below what shows. */
export class NearWatcher {
  private listeners = new Map<Element, Listener>()
  private observer: IntersectionObserver | null = null

  /** Starts watching, inside the column's scrolling body. Cards that registered first are included. */
  attach(root: HTMLElement) {
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) this.listeners.get(entry.target)?.(entry.isIntersecting)
      },
      { root, rootMargin: '100% 0px' },
    )
    for (const element of this.listeners.keys()) this.observer.observe(element)
  }

  detach() {
    this.observer?.disconnect()
    this.observer = null
  }

  watch(element: Element, listener: Listener): () => void {
    this.listeners.set(element, listener)
    this.observer?.observe(element)
    return () => {
      this.listeners.delete(element)
      this.observer?.unobserve(element)
    }
  }
}

export const NearContext = createContext<NearWatcher | null>(null)

/** One card's nearness, kept outside React, so a change re-renders the card only when it matters. */
class CardNearness {
  // Near until measured, so a card that mounts during a drag (the dragged card arriving in a new
  // column) can take part at once.
  private near = true

  get(): boolean {
    return this.near
  }

  set(near: boolean) {
    this.near = near
  }
}

/**
 * Whether the card is near the visible part of its column, while the column is in play (`hot`); false
 * otherwise. The nearness is read as an external store, so scrolling re-renders nothing: only while
 * the column is in play does a change re-render the card. `keep` holds it near, for the card being
 * dragged.
 */
export function useNearInPlay(nodeRef: RefObject<HTMLElement | null>, hot: boolean, keep: () => boolean): boolean {
  const watcher = useContext(NearContext)
  const [nearness] = useState(() => new CardNearness())
  const keepRef = useRef(keep)

  useLayoutEffect(() => {
    keepRef.current = keep
  })

  const subscribe = useCallback(
    (onChange: () => void) => {
      const element = nodeRef.current
      if (!watcher || !element) return () => {}
      return watcher.watch(element, (isNear) => {
        if (!isNear && keepRef.current()) return
        nearness.set(isNear)
        onChange()
      })
    },
    [watcher, nodeRef, nearness],
  )

  return useSyncExternalStore(subscribe, () => hot && nearness.get())
}
