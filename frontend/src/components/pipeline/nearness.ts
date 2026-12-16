// Which cards are near the visible part of their column. In a column in play, only those are made
// sortable, so a column of 400 cards does the work of about 20 when the pointer enters it, and when
// a card is dropped in it. Every card stays on the page.

import { createContext, useContext, useEffect, useLayoutEffect, useReducer, useRef, type RefObject } from 'react'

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

/**
 * Whether the card is near the visible part of its column. It's kept in a ref, so scrolling
 * re-renders nothing; only while the column is in play does a change re-render the card. A card
 * counts as near until measured, so one that mounts during a drag (the dragged card arriving in a
 * new column) can take part at once. `keep` holds it near, for the card being dragged.
 */
export function useNear(node: RefObject<HTMLElement | null>, hot: boolean, keep: () => boolean): boolean {
  const watcher = useContext(NearContext)
  const near = useRef(true)
  const hotNow = useRef(hot)
  const keepNow = useRef(keep)
  const [, rerender] = useReducer((n: number) => n + 1, 0)

  useLayoutEffect(() => {
    hotNow.current = hot
    keepNow.current = keep
  })

  useEffect(() => {
    const element = node.current
    if (!watcher || !element) return
    return watcher.watch(element, (isNear) => {
      if (near.current === isNear || (!isNear && keepNow.current())) return
      near.current = isNear
      if (hotNow.current) rerender()
    })
  }, [watcher, node])

  return near.current
}
