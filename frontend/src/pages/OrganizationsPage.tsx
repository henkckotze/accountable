import { Plus } from 'lucide-react'
import { useState } from 'react'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { OrganizationForm } from '@/components/forms/OrganizationForm'
import { EmptyState } from '@/components/layout/EmptyState'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { HeaderSkeleton, TableSkeleton } from '@/components/layout/Skeletons'
import { DataTable, type Column } from '@/components/table/DataTable'
import { useTableUrlState, type Sort } from '@/components/table/useTableUrlState'
import { Button } from '@/components/ui/button'
import { websiteLabel } from '@/lib/display'
import { formatCount, formatMoney } from '@/lib/format'
import { useOrganizations } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { OrganizationListItem } from '@/lib/types'

const DEFAULT_SORT: Sort = { id: 'name', desc: false }
const NOUN = { one: 'organization', many: 'organizations' }

const COLUMNS: Column<OrganizationListItem>[] = [
  { id: 'name', header: 'Name', value: (o) => o.name },
  { id: 'industry', header: 'Industry', value: (o) => o.industry },
  {
    id: 'website',
    header: 'Website',
    value: (o) => (o.website ? websiteLabel(o.website) : null),
    cell: (o) =>
      o.website ? (
        <a href={o.website} target="_blank" rel="noreferrer noopener">
          {websiteLabel(o.website)}
        </a>
      ) : null,
  },
  {
    id: 'contacts',
    header: 'Contacts',
    value: (o) => o.contact_count,
    cell: (o) => formatCount(o.contact_count),
    align: 'right',
  },
  {
    id: 'open_deals',
    header: 'Open deals',
    value: (o) => o.open_deal_count,
    cell: (o) => formatCount(o.open_deal_count),
    align: 'right',
  },
  {
    id: 'open_value',
    header: 'Open value',
    value: (o) => o.open_value,
    cell: (o) => formatMoney(o.open_value),
    align: 'right',
  },
]

const searchText = (o: OrganizationListItem) =>
  [o.name, o.industry, o.website && websiteLabel(o.website)].filter(Boolean).join(' ')
const rowId = (o: OrganizationListItem) => o.id
const rowHref = (o: OrganizationListItem) => `/organizations/${o.id}`
const rowLabel = (o: OrganizationListItem) => o.name

export function OrganizationsPage() {
  const organizations = useOrganizations()
  const canEdit = useCanEdit()
  const state = useTableUrlState(DEFAULT_SORT)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<OrganizationListItem | null>(null)
  const [deleting, setDeleting] = useState<OrganizationListItem | null>(null)

  if (organizations.isPending) {
    return (
      <>
        <HeaderSkeleton />
        <TableSkeleton />
      </>
    )
  }
  if (organizations.isError) return <LoadError what="the organizations" onRetry={() => organizations.refetch()} />

  const newButton = canEdit ? (
    <Button onClick={() => setAdding(true)}>
      <Plus /> New organization
    </Button>
  ) : undefined

  return (
    <>
      <PageHeader title="Organizations" count={formatCount(organizations.data.length)} action={newButton} />
      <DataTable
        data={organizations.data}
        columns={COLUMNS}
        searchText={searchText}
        noun={NOUN}
        state={state}
        rowId={rowId}
        rowHref={rowHref}
        rowLabel={rowLabel}
        onEdit={canEdit ? setEditing : undefined}
        onDelete={canEdit ? setDeleting : undefined}
        empty={<EmptyState message="No organizations yet." action={newButton} />}
      />
      {canEdit && (
        <>
          <OrganizationForm open={adding} onOpenChange={setAdding} />
          <OrganizationForm
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            organization={editing ?? undefined}
          />
          {deleting && (
            <DeleteRecordDialog
              kind="organization"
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
