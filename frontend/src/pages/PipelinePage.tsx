import { Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { DealForm } from '@/components/forms/DealForm'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { BoardSkeleton } from '@/components/layout/Skeletons'
import { Board } from '@/components/pipeline/Board'
import { useMoveDeal } from '@/components/pipeline/useMoveDeal'
import { Button } from '@/components/ui/button'
import { buildColumns, openTotals } from '@/lib/board'
import { todayString } from '@/lib/dates'
import { formatCount, formatMoney } from '@/lib/format'
import { useDeals } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { Deal, Stage } from '@/lib/types'

function Pill({ label, figure, value }: { label: string; figure: string; value: string }) {
  return (
    <div className="flex items-baseline gap-2 rounded-full bg-surface px-3.5 py-2 text-[13px] text-muted-ink">
      {label}
      <span className="num text-sm leading-[normal] font-semibold text-ink" data-figure={figure}>
        {value}
      </span>
    </div>
  )
}

export function PipelinePage() {
  const deals = useDeals()
  const canEdit = useCanEdit()
  const navigate = useNavigate()
  const [adding, setAdding] = useState<Stage | null>(null)
  const [editing, setEditing] = useState<Deal | null>(null)
  const move = useMoveDeal(setEditing)
  const today = todayString()
  const columns = useMemo(() => buildColumns(deals.data ?? []), [deals.data])
  const totals = useMemo(() => openTotals(columns), [columns])
  const open = useCallback((id: number) => navigate(`/deals/${id}`), [navigate])

  return (
    // The board fills the window under the top bar, and each column scrolls on its own.
    <div className="-mb-10 flex h-[calc(100vh-64px-28px)] min-h-[480px] flex-col">
      <PageHeader
        title="Pipeline"
        className="items-center"
        action={
          canEdit && (
            <Button onClick={() => setAdding('new')}>
              <Plus /> New deal
            </Button>
          )
        }
      >
        {deals.data && (
          <div className="ml-4 flex gap-3" aria-label="Open deals">
            <Pill label="Open value" figure="open-value" value={formatMoney(totals.value)} />
            <Pill label="Expected revenue" figure="open-expected" value={formatMoney(totals.expected)} />
            <Pill label="Open deals" figure="open-count" value={formatCount(totals.count)} />
          </div>
        )}
      </PageHeader>
      {deals.isPending ? (
        <BoardSkeleton />
      ) : deals.isError ? (
        <LoadError what="the deals" onRetry={() => deals.refetch()} />
      ) : (
        <Board
          deals={deals.data}
          columns={columns}
          today={today}
          readOnly={!canEdit}
          onMove={move}
          onAdd={setAdding}
          onOpen={open}
        />
      )}
      {canEdit && (
        <>
          <DealForm
            open={adding !== null}
            onOpenChange={(next) => !next && setAdding(null)}
            defaults={{ stage: adding ?? 'new' }}
          />
          <DealForm
            open={editing !== null}
            onOpenChange={(next) => !next && setEditing(null)}
            deal={editing ?? undefined}
          />
        </>
      )}
    </div>
  )
}
