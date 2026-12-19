import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Calendar } from 'lucide-react'
import { memo, useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react'
import { LateLabel } from '@/components/common/badges'
import { sameCardFace } from '@/lib/board'
import { isLate, STAGE_COLORS } from '@/lib/deals'
import { formatDate, formatMoney, formatPercent } from '@/lib/format'
import type { Deal } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useNearInPlay } from './nearness'

export const INSTRUCTIONS_ID = 'pipeline-instructions'
export const INSTRUCTIONS =
  'To move this deal, press Space. Use the arrow keys to move it, then Space to drop it, or Escape to cancel. Press Enter to open it.'

type ViewProps = { deal: Deal; today: string; lifted?: boolean }

/** A card: value and probability, the name, organization and main contact, then the close date. */
export const DealCardView = memo(
  function DealCardView({ deal, today, lifted }: ViewProps) {
    const color = STAGE_COLORS[deal.stage]
    const late = isLate(deal.stage, deal.close_date, today)
    return (
      <div className={cn('rounded-card bg-surface px-3.5 py-3', lifted && 'shadow-drag')}>
        <div className="flex items-center justify-between gap-2">
          <span className="num text-base leading-[normal] font-semibold tracking-[-0.02em]">
            {formatMoney(deal.value)}
          </span>
          <span
            className="num rounded-full px-2 py-px text-[11px] leading-[18px] font-semibold"
            style={{ background: color.tint, color: color.ink }}
          >
            {formatPercent(deal.probability)}
          </span>
        </div>
        <div className="mt-1.5 line-clamp-2 leading-[1.3] font-semibold">{deal.name}</div>
        <div className="mt-1 text-xs text-muted-ink">
          <div className="truncate">{deal.organization?.name ?? 'No organization'}</div>
          <div className="truncate">{deal.main_contact.name}</div>
        </div>
        <div className="mt-2.5 flex items-center justify-between border-t border-grid pt-2 text-xs text-muted-ink">
          <span className={cn('flex items-center gap-1.5', late && 'font-medium text-raspberry-ink')}>
            <Calendar className="size-3" aria-hidden />
            {formatDate(deal.close_date)}
          </span>
          {late && <LateLabel />}
        </div>
      </div>
    )
  },
  // When a move renumbers a column, the cards that look the same don't re-render.
  (a, b) => a.today === b.today && a.lifted === b.lifted && sameCardFace(a.deal, b.deal),
)

// dnd-kit's activators read only `nativeEvent` from the event they're given.
type Activator = (event: { nativeEvent: Event }) => void

type Binding = {
  onPointerDown?: Activator
  onKeyDown?: Activator
  isDragging: boolean
}

type BindingProps = {
  id: number
  nodeRef: RefObject<HTMLDivElement | null>
  bindingRef: RefObject<Binding | null>
  pendingRef: RefObject<PointerEvent | null>
}

/**
 * Makes a card sortable while its column is in play and the card is near the visible part of the
 * column (nearness.ts). It renders nothing: it gives dnd-kit the card's
 * element and moves that element during a drag, so the card itself doesn't re-render as the drag
 * goes on, and the element (with its focus, or a click under way) stays the same when the column
 * comes into play.
 */
function SortableBinding({ id, nodeRef, bindingRef, pendingRef }: BindingProps) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  useLayoutEffect(() => {
    bindingRef.current = {
      onPointerDown: listeners?.onPointerDown as Activator | undefined,
      onKeyDown: listeners?.onKeyDown as Activator | undefined,
      isDragging,
    }
  })

  useLayoutEffect(() => {
    const element = nodeRef.current
    if (!element) return
    element.style.transform = CSS.Translate.toString(transform) ?? ''
    element.style.transition = transition ?? ''
    element.toggleAttribute('data-dragging', isDragging)
    if (isDragging) element.setAttribute('aria-pressed', 'true')
    else element.removeAttribute('aria-pressed')
  }, [nodeRef, transform, transition, isDragging])

  // A passive effect, so it runs after React has attached the card's element even when the card
  // mounts in a column already in play (a child's layout effects run before its parent's ref is set).
  // Declared last, so the listeners above are in place: a press that came just before the column
  // was in play starts its drag now.
  useEffect(() => {
    const element = nodeRef.current
    setNodeRef(element)
    const press = pendingRef.current
    pendingRef.current = null
    if (press) bindingRef.current?.onPointerDown?.({ nativeEvent: press })
    return () => {
      setNodeRef(null)
      bindingRef.current = null
      if (element) {
        element.style.transform = ''
        element.style.transition = ''
        element.removeAttribute('data-dragging')
        element.removeAttribute('aria-pressed')
      }
    }
  }, [nodeRef, bindingRef, pendingRef, setNodeRef])

  return null
}

type CardProps = {
  deal: Deal
  today: string
  /** The column is in play: the pointer or the keyboard focus is in it, or a drag is using it. */
  hot: boolean
  /** False for Read only people: the card opens with a click or Enter, and never becomes sortable. */
  movable: boolean
  /** Keeps the column in play while a card is pressed, and brings it into play if it wasn't yet. */
  onArm: () => void
  onOpen: (id: number) => void
}

/** A card on the board. It opens with a click or Enter, and moves with the mouse, or Space and the arrow keys. */
export const DealCard = memo(
  function DealCard({ deal, today, hot, movable, onArm, onOpen }: CardProps) {
    const nodeRef = useRef<HTMLDivElement | null>(null)
    const bindingRef = useRef<Binding | null>(null)
    const pendingRef = useRef<PointerEvent | null>(null)
    // Sortable only near the visible part of the column; the card being dragged stays sortable.
    const near = useNearInPlay(nodeRef, hot && movable, () => bindingRef.current?.isDragging === true)
    const sortable = movable && near

    function keyDown(event: KeyboardEvent<HTMLDivElement>) {
      bindingRef.current?.onKeyDown?.(event)
      if (event.key === 'Enter' && !event.defaultPrevented && !bindingRef.current?.isDragging) onOpen(deal.id)
    }

    return (
      <div
        ref={nodeRef}
        data-deal-id={deal.id}
        role="button"
        tabIndex={0}
        aria-roledescription={movable ? 'sortable' : undefined}
        aria-describedby={movable ? INSTRUCTIONS_ID : undefined}
        aria-label={`${deal.name}, ${formatMoney(deal.value)}`}
        onPointerDown={(event) => {
          onArm()
          if (bindingRef.current) bindingRef.current.onPointerDown?.(event)
          else pendingRef.current = event.nativeEvent
        }}
        onPointerUp={() => {
          pendingRef.current = null
        }}
        onKeyDown={keyDown}
        onClick={() => onOpen(deal.id)}
        className={cn(
          'rounded-card select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-dragging:opacity-40',
          movable ? 'cursor-grab touch-none' : 'cursor-pointer',
        )}
      >
        {sortable && <SortableBinding id={deal.id} nodeRef={nodeRef} bindingRef={bindingRef} pendingRef={pendingRef} />}
        <DealCardView deal={deal} today={today} />
      </div>
    )
  },
  (a, b) =>
    a.hot === b.hot &&
    a.movable === b.movable &&
    a.today === b.today &&
    a.onArm === b.onArm &&
    a.onOpen === b.onOpen &&
    sameCardFace(a.deal, b.deal),
)
