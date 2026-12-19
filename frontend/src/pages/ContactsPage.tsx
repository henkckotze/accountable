import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { StatusBadge } from '@/components/common/badges'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { ContactForm } from '@/components/forms/ContactForm'
import { EmptyState } from '@/components/layout/EmptyState'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { HeaderSkeleton, TableSkeleton } from '@/components/layout/Skeletons'
import { DataTable, type Column } from '@/components/table/DataTable'
import { useTableUrlState, type Sort } from '@/components/table/useTableUrlState'
import { Button } from '@/components/ui/button'
import { telHref } from '@/lib/display'
import { formatCount } from '@/lib/format'
import { useContacts } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { Contact, ContactStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const DEFAULT_SORT: Sort = { id: 'name', desc: false }
const NOUN = { one: 'contact', many: 'contacts' }
const STATUS_ORDER: Record<ContactStatus, number> = { lead: 0, qualified: 1, customer: 2 }
const FILTERS: { value: ContactStatus | null; label: string }[] = [
  { value: null, label: 'All' },
  { value: 'lead', label: 'Leads' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'customer', label: 'Customers' },
]

const COLUMNS: Column<Contact>[] = [
  { id: 'name', header: 'Name', value: (c) => c.name },
  {
    id: 'organization',
    header: 'Organization',
    value: (c) => c.organization?.name ?? null,
    cell: (c) =>
      c.organization ? <Link to={`/organizations/${c.organization.id}`}>{c.organization.name}</Link> : null,
  },
  { id: 'job_title', header: 'Job title', value: (c) => c.job_title },
  {
    id: 'email',
    header: 'Email',
    value: (c) => c.email,
    cell: (c) => c.email && <a href={`mailto:${c.email}`}>{c.email}</a>,
  },
  {
    id: 'phone',
    header: 'Phone',
    value: (c) => c.phone,
    cell: (c) => {
      if (!c.phone) return null
      const href = telHref(c.phone)
      return href ? <a href={href}>{c.phone}</a> : c.phone
    },
    className: 'whitespace-nowrap',
  },
  {
    id: 'status',
    header: 'Status',
    value: (c) => STATUS_ORDER[c.status],
    cell: (c) => <StatusBadge status={c.status} />,
  },
]

const searchText = (c: Contact) =>
  [c.name, c.email, c.phone, c.job_title, c.organization?.name].filter(Boolean).join(' ')
const rowId = (c: Contact) => c.id
const rowHref = (c: Contact) => `/contacts/${c.id}`
const rowLabel = (c: Contact) => c.name

function readStatus(value: string | null): ContactStatus | null {
  return value === 'lead' || value === 'qualified' || value === 'customer' ? value : null
}

export function ContactsPage() {
  const contacts = useContacts()
  const canEdit = useCanEdit()
  const state = useTableUrlState(DEFAULT_SORT)
  const status = readStatus(state.status)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)

  const counts = useMemo(() => {
    const result: Record<ContactStatus, number> = { lead: 0, qualified: 0, customer: 0 }
    for (const contact of contacts.data ?? []) result[contact.status] += 1
    return result
  }, [contacts.data])
  const shown = useMemo(
    () => (status ? (contacts.data ?? []).filter((c) => c.status === status) : (contacts.data ?? [])),
    [contacts.data, status],
  )

  if (contacts.isPending) {
    return (
      <>
        <HeaderSkeleton />
        <TableSkeleton />
      </>
    )
  }
  if (contacts.isError) return <LoadError what="the contacts" onRetry={() => contacts.refetch()} />

  const newButton = canEdit ? (
    <Button onClick={() => setAdding(true)}>
      <Plus /> New contact
    </Button>
  ) : undefined

  const filter = (
    <div role="group" aria-label="Status" className="inline-flex gap-1 rounded-control bg-page p-1">
      {FILTERS.map((option) => {
        const count = option.value ? counts[option.value] : contacts.data.length
        const on = status === option.value
        return (
          <button
            key={option.label}
            type="button"
            aria-pressed={on}
            onClick={() => state.setStatus(option.value)}
            className={cn(
              'inline-flex h-[30px] cursor-pointer items-center gap-2 rounded-[6px] px-3 text-sm font-medium text-muted-ink transition-colors duration-150 hover:text-ink',
              on && 'bg-surface text-ink shadow-segment',
            )}
          >
            {option.label}
            <span className="num text-xs text-muted-ink">{formatCount(count)}</span>
          </button>
        )
      })}
    </div>
  )

  return (
    <>
      <PageHeader title="Contacts" count={formatCount(contacts.data.length)} action={newButton} />
      <DataTable
        data={shown}
        columns={COLUMNS}
        searchText={searchText}
        noun={NOUN}
        state={state}
        rowId={rowId}
        rowHref={rowHref}
        rowLabel={rowLabel}
        onEdit={canEdit ? setEditing : undefined}
        onDelete={canEdit ? setDeleting : undefined}
        toolbar={filter}
        empty={contacts.data.length === 0 ? <EmptyState message="No contacts yet." action={newButton} /> : undefined}
        noFilterMatches={`No contacts with this status yet.`}
      />
      {canEdit && (
        <>
          <ContactForm open={adding} onOpenChange={setAdding} defaults={{ status: status ?? 'lead' }} />
          <ContactForm
            open={editing !== null}
            onOpenChange={(open) => !open && setEditing(null)}
            contact={editing ?? undefined}
          />
          {deleting && (
            <DeleteRecordDialog
              kind="contact"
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
