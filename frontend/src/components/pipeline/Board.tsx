// The pipeline board (spec 5.7), following dnd-kit's multiple-containers example: one SortableContext
// per column, each column also a droppable so an empty column or the space below its last card takes
// a drop, a DragOverlay for the card being dragged, keyboard dragging, and auto-scroll in each column.

import {
  closestCenter,
  DndContext,
  DragOverlay,
  getFirstCollision,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { columnIds, stableColumns, totalsOf, type Columns, type Move } from '@/lib/board'
import { STAGE_NAMES, STAGES } from '@/lib/deals'
import type { Deal, Stage } from '@/lib/types'
import { BoardColumn } from './BoardColumn'
import { DealCardView, INSTRUCTIONS, INSTRUCTIONS_ID } from './DealCard'

type Ids = Record<Stage, number[]>

function stageOfColumn(id: UniqueIdentifier): Stage | null {
  const text = String(id)
  return text.startsWith('column:') ? (text.slice(7) as Stage) : null
}

/**
 * Where a card dropped at height `y` lands in a column whose cards aren't sortable yet: before the
 * first card whose middle is below it, read from the page.
 */
function indexAt(stage: Stage, y: number, skip: number): number {
  const cards = document.querySelectorAll<HTMLElement>(`[data-stage="${stage}"] [data-deal-id]`)
  let index = 0
  for (const card of cards) {
    if (Number(card.dataset.dealId) === skip) continue
    const rect = card.getBoundingClientRect()
    if (rect.top + rect.height / 2 > y) return index
    index += 1
  }
  return index
}

function containerOf(items: Ids, id: UniqueIdentifier): Stage | null {
  const stage = stageOfColumn(id)
  if (stage) return stage
  return STAGES.find((s) => items[s].includes(Number(id))) ?? null
}

/**
 * Each column's cards for the given ids. A column keeps the same array while its cards look the same
 * (stableColumns), so a drop re-renders only the columns it changed. The columns last shown are kept
 * in state, and made again in the render that brings new ids or deals.
 */
function useStableColumns(ids: Ids, byId: Map<number, Deal>): Columns {
  const [shown, setShown] = useState(() => ({ ids, byId, columns: stableColumns(ids, byId, null) }))
  if (shown.ids === ids && shown.byId === byId) return shown.columns
  const columns = stableColumns(ids, byId, shown.columns)
  setShown({ ids, byId, columns })
  return columns
}

// Fixed objects: a new one at each render would make dnd-kit rebuild its context, and every
// sortable card in play would re-render with it.
const MEASURING = { droppable: { strategy: MeasuringStrategy.WhileDragging } }
const DROP_ANIMATION = { duration: 150, easing: 'ease-out' }
const SCREEN_READER = { draggable: INSTRUCTIONS }

type Props = {
  deals: Deal[]
  /** The deals by stage, in board order (buildColumns). */
  columns: Columns
  today: string
  /** For Read only people: no "+" in the headers, and cards open but can't be dragged (RBAC.md). */
  readOnly?: boolean
  onMove: (move: Move) => void
  onAdd: (stage: Stage) => void
  onOpen: (id: number) => void
}

export function Board({ deals, columns, today, readOnly = false, onMove, onAdd, onOpen }: Props) {
  const ids = useMemo(() => columnIds(columns), [columns])
  const byId = useMemo(() => new Map(deals.map((deal) => [deal.id, deal])), [deals])
  const totals = useMemo(
    () =>
      Object.fromEntries(STAGES.map((s) => [s, totalsOf(columns[s])])) as Record<Stage, ReturnType<typeof totalsOf>>,
    [columns],
  )

  // While a card is dragged, the columns' ids live here, so the card can move between columns
  // before it's dropped. Only the columns it leaves and enters get new arrays, so only they re-render.
  const [dragIds, setDragIds] = useState<Ids | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const startedIn = useRef<{ stage: Stage; index: number } | null>(null)
  const firstOver = useRef(false)
  const lastOverId = useRef<UniqueIdentifier | null>(null)
  const items = dragIds ?? ids
  const columnDeals = useStableColumns(items, byId)

  // Only the cards in columns in play are sortable (see DealCard), so a drag re-renders only them: the
  // column under the pointer, the one with the keyboard focus, and the one holding the dragged card
  // (until a moment after the drop).
  const [pointerStage, setPointerStage] = useState<Stage | null>(null)
  const [focusStage, setFocusStage] = useState<Stage | null>(null)
  const [dragStage, setDragStage] = useState<Stage | null>(null)
  const cooling = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(cooling.current), [])

  // The pointer's column, read at every pointer move: set only when it changes.
  const pointerAt = useRef<Stage | null>(null)
  const pointerIn = useCallback((stage: Stage) => {
    if (pointerAt.current === stage) return
    pointerAt.current = stage
    setPointerStage(stage)
  }, [])
  const pointerOut = useCallback((stage: Stage) => {
    if (pointerAt.current !== stage) return
    pointerAt.current = null
    setPointerStage(null)
  }, [])
  const focusIn = useCallback((stage: Stage) => setFocusStage(stage), [])
  const focusOut = useCallback((stage: Stage) => setFocusStage((current) => (current === stage ? null : current)), [])
  const isHot = (stage: Stage) => stage === pointerStage || stage === focusStage || stage === dragStage

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  )

  /** The pointer's column, then the card in it nearest the dragged card; an empty column itself. */
  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      const pointerHits = pointerWithin(args)
      const hits = pointerHits.length > 0 ? pointerHits : rectIntersection(args)
      let overId = getFirstCollision(hits, 'id')
      if (overId != null) {
        const stage = stageOfColumn(overId)
        if (stage) {
          const inColumn = items[stage]
          if (inColumn.length > 0) {
            const nearest = closestCenter({
              ...args,
              droppableContainers: args.droppableContainers.filter((c) => inColumn.includes(Number(c.id))),
            })
            overId = nearest[0]?.id ?? overId
          }
        }
        lastOverId.current = overId
        return [{ id: overId }]
      }
      return lastOverId.current != null ? [{ id: lastOverId.current }] : []
    },
    [items],
  )

  function dragStart({ active }: DragStartEvent) {
    const id = Number(active.id)
    const stage = containerOf(ids, id)
    if (!stage) return
    startedIn.current = { stage, index: ids[stage].indexOf(id) }
    clearTimeout(cooling.current)
    // During a drag, the column holding the card is the one in play.
    pointerAt.current = null
    setPointerStage(null)
    firstOver.current = true
    setDragStage(stage)
    setActiveId(id)
    setDragIds(ids)
  }

  function dragOver({ active, over }: DragOverEvent) {
    if (!over) return
    const entered = containerOf(items, over.id)
    if (entered) setDragStage(entered)
    setDragIds((current) => {
      if (!current) return current
      const from = containerOf(current, active.id)
      const to = containerOf(current, over.id)
      if (!from || !to || from === to) return current
      const target = current[to]
      const overIndex = target.indexOf(Number(over.id))
      const translated = active.rect.current.translated
      const id = Number(active.id)
      let index = target.length
      if (overIndex >= 0) {
        const below = translated && translated.top > over.rect.top + over.rect.height / 2
        index = overIndex + (below ? 1 : 0)
      } else if (translated) {
        index = Math.min(target.length, indexAt(to, translated.top + translated.height / 2, id))
      }
      return {
        ...current,
        [from]: current[from].filter((item) => item !== id),
        [to]: [...target.slice(0, index), id, ...target.slice(index)],
      }
    })
  }

  function finish() {
    setActiveId(null)
    setDragIds(null)
    startedIn.current = null
    lastOverId.current = null
    // The column the card landed in goes back to plain cards a moment after the drop, not in its render.
    clearTimeout(cooling.current)
    cooling.current = setTimeout(() => setDragStage(null), 400)
  }

  function dragEnd({ active, over }: DragEndEvent) {
    const current = dragIds
    const start = startedIn.current
    if (!current || !start || !over) {
      finish()
      return
    }
    const id = Number(active.id)
    const stage = containerOf(current, id)
    if (!stage) {
      finish()
      return
    }
    let column = current[stage]
    const overIndex = column.indexOf(Number(over.id))
    if (overIndex >= 0) column = arrayMove(column, column.indexOf(id), overIndex)
    const index = column.indexOf(id)
    finish()
    if (stage !== start.stage || index !== start.index) onMove({ dealId: id, stage, index })
  }

  const active = activeId != null ? byId.get(activeId) : undefined

  const announcements: Announcements = useMemo(() => {
    const nameOf = (id: UniqueIdentifier) => byId.get(Number(id))?.name ?? 'The deal'
    const place = (id: UniqueIdentifier) => {
      const stage = containerOf(items, id)
      if (!stage) return ''
      const index = items[stage].indexOf(Number(id))
      return ` in ${STAGE_NAMES[stage]}${index >= 0 ? `, place ${index + 1} of ${items[stage].length}` : ''}`
    }
    return {
      onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}${place(active.id)}.`,
      onDragOver: ({ active, over }) => {
        // When a drag starts, the card is over its own place: "Picked up" has said where that is.
        const first = firstOver.current
        firstOver.current = false
        if (first && over?.id === active.id) return undefined
        return over ? `${nameOf(active.id)} is over${place(over.id)}.` : `${nameOf(active.id)} isn't over a column.`
      },
      // Over a card, the card lands in that card's place (see dragEnd); over a column, where it is.
      onDragEnd: ({ active, over }) =>
        over
          ? `Dropped ${nameOf(active.id)}${stageOfColumn(over.id) ? place(active.id) : place(over.id)}.`
          : `${nameOf(active.id)} was put back.`,
      onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled. It's back where it was.`,
    }
  }, [byId, items])
  const accessibility = useMemo(() => ({ announcements, screenReaderInstructions: SCREEN_READER }), [announcements])

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={MEASURING}
      onDragStart={dragStart}
      onDragOver={dragOver}
      onDragEnd={dragEnd}
      onDragCancel={finish}
      accessibility={accessibility}
    >
      <div className="grid min-h-0 flex-1 grid-cols-[repeat(6,minmax(200px,1fr))] gap-3 overflow-x-auto">
        {STAGES.map((stage) => (
          <BoardColumn
            key={stage}
            stage={stage}
            deals={columnDeals[stage]}
            count={totals[stage].count}
            value={totals[stage].value}
            expected={totals[stage].expected}
            today={today}
            readOnly={readOnly}
            onAdd={onAdd}
            onOpen={onOpen}
            hot={isHot(stage)}
            onPointerIn={pointerIn}
            onPointerOut={pointerOut}
            onFocusIn={focusIn}
            onFocusOut={focusOut}
          />
        ))}
      </div>
      <p id={INSTRUCTIONS_ID} hidden>
        {INSTRUCTIONS}
      </p>
      {/* The pointer passes through it, so a card can be pressed again while the last drop settles. */}
      <DragOverlay dropAnimation={DROP_ANIMATION} className="pointer-events-none">
        {active ? <DealCardView deal={active} today={today} lifted /> : null}
      </DragOverlay>
    </DndContext>
  )
}
