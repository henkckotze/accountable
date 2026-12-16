import { act, render, screen } from '@testing-library/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NearContext, NearWatcher, useNearInPlay } from './nearness'

/** An IntersectionObserver that reports only when the test says a card has scrolled. */
class ScrollObserver {
  static latest: ScrollObserver | null = null
  readonly callback: IntersectionObserverCallback
  readonly options: IntersectionObserverInit | undefined
  readonly targets = new Set<Element>()

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback
    this.options = options
    ScrollObserver.latest = this
  }

  observe(target: Element) {
    this.targets.add(target)
  }

  unobserve(target: Element) {
    this.targets.delete(target)
  }

  disconnect() {
    this.targets.clear()
  }
}

/** Reports that the card has scrolled near the visible part of its column, or away from it. */
function scroll(name: string, near: boolean) {
  const target: Element = screen.getByText(new RegExp(`^${name}:`))
  const observer = ScrollObserver.latest!
  expect(observer.targets.has(target)).toBe(true)
  const entry = { target, isIntersecting: near } as IntersectionObserverEntry
  act(() => observer.callback([entry], observer as unknown as IntersectionObserver))
}

function Column({ children }: { children: ReactNode }) {
  const [watcher] = useState(() => new NearWatcher())
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    watcher.attach(body.current!)
    return () => watcher.detach()
  }, [watcher])
  return (
    <div ref={body}>
      <NearContext value={watcher}>{children}</NearContext>
    </div>
  )
}

let renders = 0

function Card({ name, hot, held = false }: { name: string; hot: boolean; held?: boolean }) {
  const nodeRef = useRef<HTMLDivElement>(null)
  const near = useNearInPlay(nodeRef, hot, () => held)
  useEffect(() => {
    renders += 1
  })
  return (
    <div ref={nodeRef}>
      {name}: {near ? 'near' : 'not near'}
    </div>
  )
}

const shown = (name: string) => screen.getByText(new RegExp(`^${name}:`)).textContent

beforeEach(() => {
  renders = 0
  vi.stubGlobal('IntersectionObserver', ScrollObserver)
})
afterEach(() => vi.unstubAllGlobals())

describe('useNearInPlay', () => {
  it('counts a card as near until it is measured, while its column is in play', () => {
    render(
      <Column>
        <Card name="Dock scanners" hot />
      </Column>,
    )
    expect(shown('Dock scanners')).toBe('Dock scanners: near')
  })

  it('follows the scrolling while the column is in play', () => {
    render(
      <Column>
        <Card name="Dock scanners" hot />
      </Column>,
    )
    scroll('Dock scanners', false)
    expect(shown('Dock scanners')).toBe('Dock scanners: not near')
    scroll('Dock scanners', true)
    expect(shown('Dock scanners')).toBe('Dock scanners: near')
  })

  it('re-renders nothing while the column is out of play, and catches up when it comes into play', () => {
    const { rerender } = render(
      <Column>
        <Card name="Dock scanners" hot={false} />
      </Column>,
    )
    expect(shown('Dock scanners')).toBe('Dock scanners: not near')
    const before = renders
    scroll('Dock scanners', false)
    scroll('Dock scanners', true)
    scroll('Dock scanners', false)
    expect(renders).toBe(before)

    rerender(
      <Column>
        <Card name="Dock scanners" hot />
      </Column>,
    )
    expect(shown('Dock scanners')).toBe('Dock scanners: not near')
  })

  it('keeps a held card near when it scrolls away', () => {
    render(
      <Column>
        <Card name="Dock scanners" hot held />
      </Column>,
    )
    scroll('Dock scanners', false)
    expect(shown('Dock scanners')).toBe('Dock scanners: near')
  })

  it('counts a card outside any column as near', () => {
    render(<Card name="Dock scanners" hot />)
    expect(shown('Dock scanners')).toBe('Dock scanners: near')
  })
})

describe('NearWatcher', () => {
  it('watches the cards a screen above and below what the column shows', () => {
    render(
      <Column>
        <Card name="Dock scanners" hot />
        <Card name="Fleet tablets" hot />
      </Column>,
    )
    const observer = ScrollObserver.latest!
    expect(observer.options?.rootMargin).toBe('100% 0px')
    expect(observer.targets.size).toBe(2)
  })

  it('stops watching a card that leaves the column, and every card when the column goes', () => {
    const { rerender, unmount } = render(
      <Column>
        <Card name="Dock scanners" hot />
        <Card name="Fleet tablets" hot />
      </Column>,
    )
    const observer = ScrollObserver.latest!
    rerender(
      <Column>
        <Card name="Dock scanners" hot />
      </Column>,
    )
    expect(observer.targets.size).toBe(1)
    unmount()
    expect(observer.targets.size).toBe(0)
  })
})
