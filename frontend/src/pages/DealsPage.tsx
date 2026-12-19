import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { StageBadge } from '@/components/common/badges'
import { CloseDate } from '@/components/common/CloseDate'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { DealForm } from '@/components/forms/DealForm'
import { EmptyState } from '@/components/layout/EmptyState'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { HeaderSkeleton, TableSkeleton } from '@/components/layout/Skeletons'
import { DataTable, type Column } from '@/components/table/DataTable'
import { useTableUrlState, type Sort } from '@/components/table/useTableUrlState'
import { Button } from '@/components/ui/button'
import { expectedRevenue, STAGE_NAMES, STAGES } from '@/lib/deals'
import { formatCount, formatMoney, formatPercent } from '@/lib/format'
import { useDeals } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { Deal } from '@/lib/types'

const DEFAULT_SORT: Sort = { id: 'close_date', desc: true }
const NOUN = { one: 'deal', many: 'deals' }

const COLUMNS: Column<Deal>[] = [
  { id: 'name', header: 'Name', value: (d) => d.name },
  {
    id: 'organization',
    header: 'Organization',
    value: (d) => d.organization?.name ?? null,
    cell: (d) =>
      d.organization ? <Link to={`/organizations/${d.organization.id}`}>{d.organization.name}</Link> : null,
  },
  {
    id: 'main_contact',
    header: 'Main contact',
    value: (d) => d.main_contact.name,
    cell: (d) => <Link to={`/contacts/${d.main_contact.id}`}>{d.main_contact.name}</Link>,
  },
  { id: 'stage', header: 'Stage', value: (d) => STAGES.indexOf(d.stage), cell: (d) => <StageBadge stage={d.stage} /> },
  { id: 'value', header: 'Value', value: (d) => d.value, cell: (d) => formatMoney(d.value), align: 'right' },
  {
    id: 'probability',
    header: 'Probability',
    value: (d) => d.probability,
    cell: (d) => formatPercent(d.probability),
    align: 'right',
  },
  {
    id: 'expected',
    header: 'Expected revenue',
    value: (d) => expectedRevenue(d.value, d.probability),
    cell: (d) => formatMoney(expectedRevenue(d.value, d.probability)),
    align: 'right',
  },
  { id: 'close_date', header: 'Close date', value: (d) => d.close_date, cell: (d) => <CloseDate deal={d} /> },
]

const searchText = (d: Deal) =>
  [d.name, d.organization?.name, d.main_contact.name, STAGE_NAMES[d.stage]].filter(Boolean).join(' ')
const rowId = (d: Deal) => d.id
const rowHref = (d: Deal) => `/deals/${d.id}`
const rowLabel = (d: Deal) => d.name

export function DealsPage() {
  const deals = useDeals()
  const canEdit = useCanEdit()
  const state = useTableUrlState(DEFAULT_SORT)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Deal | null>(null)
  const [deleting, setDeleting] = useState<Deal | null>(null)

  if (deals.isPending) {
    return (
      <>
        <HeaderSkeleton />
        <TableSkeleton />
      </>
    )
  }
  if (deals.isError) return <LoadError what="the deals" onRetry={() => deals.refetch()} />

  const newButton = canEdit ? (
    <Button onClick={() => setAdding(true)}>
      <Plus /> New deal
    </Button>
  ) : undefined

  return (
    <>
      <PageHeader title="Deals" count={formatCount(deals.data.length)} action={newButton} />
      <DataTable
        data={deals.data}
        columns={COLUMNS}
        searchText={searchText}
        noun={NOUN}
        state={state}
        rowId={rowId}
        rowHref={rowHref}
        rowLabel={rowLabel}
        onEdit={canEdit ? setEditing : undefined}
        onDelete={canEdit ? setDeleting : undefined}
        empty={<EmptyState message="No deals yet." action={newButton} />}
      />
      {canEdit && (
        <>
          <DealForm open={adding} onOpenChange={setAdding} />
          <DealForm
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            deal={editing ?? undefined}
          />
          {deleting && (
            <DeleteRecordDialog
              kind="deal"
              id={deleting.id}
              name={deleting.name}
              open
              onOpenChange={(open) => !open && setDeleting(null)}
            />
          )}
        </>
      )}
    </>
  )
}
