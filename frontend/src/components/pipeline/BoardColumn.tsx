import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { StageDot } from '@/components/common/badges'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isOpen, STAGE_COLORS, STAGE_NAMES } from '@/lib/deals'
import { formatCount, formatMoney } from '@/lib/format'
import type { Deal, Stage } from '@/lib/types'
import { DealCard } from './DealCard'
import { NearContext, NearWatcher } from './nearness'

export const columnId = (stage: Stage) => `column:${stage}`

/**
 * The column's card list, which scrolls on its own. It is a drop target too, so an empty column or
 * the space below the last card takes a drop. It re-renders at each step of a drag, but its cards
 * (the same elements each time) don't.
 */
function ColumnBody({ stage, children }: { stage: Stage; children: ReactNode }) {
  const { setNodeRef } = useDroppable({ id: columnId(stage) })
  const body = useRef<HTMLDivElement | null>(null)
  const [watcher] = useState(() => new NearWatcher())
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      body.current = element
      setNodeRef(element)
    },
    [setNodeRef],
  )
  // Runs after the cards have registered (a child's effects run first).
  useEffect(() => {
    if (body.current) watcher.attach(body.current)
    return () => watcher.detach()
  }, [watcher])
  return (
    <div ref={ref} className="scroll-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-6">
      <NearContext value={watcher}>{children}</NearContext>
    </div>
  )
}

type Props = {
  stage: Stage
  /** Its cards, in order (stableColumns). */
  deals: Deal[]
  count: number
  value: number
  expected: number
  today: string
  /** No "+", and cards that can't be dragged. */
  readOnly: boolean
  onAdd: (stage: Stage) => void
  onOpen: (id: number) => void
  /** In play: the pointer or the keyboard focus is in it, or a drag started in it or passed through it. */
  hot: boolean
  onPointerIn: (stage: Stage) => void
  onPointerOut: (stage: Stage) => void
  onFocusIn: (stage: Stage) => void
  onFocusOut: (stage: Stage) => void
}

/** A column: the header panel with its figures, and its cards, which scroll on their own. */
/**
 * The cards a column shows when the board first opens: more than fit on screen. The rest follow in a
 * background render straight after, so the board shows within the speed limit with 1,000 deals.
 */
const FIRST_CARDS = 24

export const BoardColumn = memo(function BoardColumn({
  stage,
  deals,
  count,
  value,
  expected,
  today,
  readOnly,
  onAdd,
  onOpen,
  hot,
  onPointerIn,
  onPointerOut,
  onFocusIn,
  onFocusOut,
}: Props) {
  const arm = useCallback(() => onPointerIn(stage), [onPointerIn, stage])
  const ids = useMemo(() => deals.map((deal) => deal.id), [deals])
  // Only on opening: after that every card is shown, so a move never hides one.
  const [allShown, setAllShown] = useState(deals.length <= FIRST_CARDS)
  useEffect(() => {
    if (!allShown) startTransition(() => setAllShown(true))
  }, [allShown])
  const shown = allShown ? deals : deals.slice(0, FIRST_CARDS)
  const color = STAGE_COLORS[stage]
  const share = value > 0 ? Math.min(100, (expected / value) * 100) : 0
  const name = STAGE_NAMES[stage]

  return (
    <section
      aria-label={name}
      data-stage={stage}
      data-hot={hot || undefined}
      className="flex min-h-0 min-w-0 flex-col"
      // Movement, not entering: after a drop the pointer is already inside, with nothing to enter.
      onPointerMove={() => onPointerIn(stage)}
      onPointerLeave={() => onPointerOut(stage)}
      onFocus={() => onFocusIn(stage)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onFocusOut(stage)
      }}
    >
      <header className="mb-3 rounded-card bg-surface px-3.5 pt-3 pb-3.5">
        {/* As tall as the "+", so the headers are the same height when Read only people have none. */}
        <div className="flex min-h-7 items-center gap-2 font-semibold">
          <StageDot stage={stage} />
          <h2>{name}</h2>
          <span className="num text-xs leading-[normal] font-medium text-muted-ink" data-figure="count">
            {formatCount(count)}
          </span>
          {!readOnly && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`New deal in ${name}`}
                  onClick={() => onAdd(stage)}
                  className="-mr-1.5 ml-auto grid size-7 cursor-pointer place-items-center rounded-control text-muted-ink transition-colors duration-150 hover:bg-ink/7 hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <Plus className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>New deal in {name}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="num mt-1.5 text-lg leading-[normal] font-semibold tracking-[-0.02em]" data-figure="value">
          {formatMoney(value)}
        </div>
        {isOpen(stage) ? (
          <>
            <div className="text-xs text-muted-ink">
              Expected{' '}
              <span className="num text-ink" data-figure="expected">
                {formatMoney(expected)}
              </span>
            </div>
            <div className="relative mt-2.5 h-1.5 rounded-[3px]" style={{ background: color.pale }} aria-hidden>
              <span
                className="absolute inset-y-0 left-0 rounded-[3px]"
                style={{ width: `${share}%`, background: color.solid }}
              />
            </div>
          </>
        ) : (
          <>
            <div className="text-xs text-muted-ink">{stage === 'won' ? 'All deals won' : 'All deals lost'}</div>
            {/* The meter's space, so every column header is the same height. */}
            <div className="mt-2.5 h-1.5" aria-hidden />
          </>
        )}
      </header>
      <ColumnBody stage={stage}>
        <SortableContext id={columnId(stage)} items={ids} strategy={verticalListSortingStrategy}>
          {shown.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              today={today}
              hot={hot}
              movable={!readOnly}
              onArm={arm}
              onOpen={onOpen}
            />
          ))}
        </SortableContext>
      </ColumnBody>
    </section>
  )
})
