import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { StatusBadge } from '@/components/common/badges'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { ContactForm } from '@/components/forms/ContactForm'
import { DealForm } from '@/components/forms/DealForm'
import { OrganizationForm } from '@/components/forms/OrganizationForm'
import { LoadError } from '@/components/layout/LoadError'
import { NotFound } from '@/components/layout/NotFound'
import { RecordSkeleton } from '@/components/layout/Skeletons'
import { DealRows } from '@/components/record/DealRows'
import { AddedBy } from '@/components/record/AddedBy'
import { Figure, Figures, MiniTable, Panel, RecordHeader, RecordLayout } from '@/components/record/parts'
import { RecordTimeline } from '@/components/timeline/RecordTimeline'
import { Button } from '@/components/ui/button'
import { NotFoundError } from '@/lib/api'
import { parseId, websiteLabel } from '@/lib/display'
import { formatMoney } from '@/lib/format'
import { useOrganization } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'

export function OrganizationPage() {
  const id = parseId(useParams().id)
  const organization = useOrganization(id)
  const canEdit = useCanEdit()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [addingContact, setAddingContact] = useState(false)
  const [addingDeal, setAddingDeal] = useState(false)

  if (Number.isNaN(id) || organization.error instanceof NotFoundError) return <NotFound kind="organization" />
  if (organization.isPending) return <RecordSkeleton />
  if (organization.isError) return <LoadError what="this organization" onRetry={() => organization.refetch()} />

  const org = organization.data

  return (
    <>
      <RecordLayout
        main={
          <>
            <RecordHeader
              title={org.name}
              addedBy={<AddedBy {...org} />}
              details={
                <>
                  {org.industry && <span>{org.industry}</span>}
                  {org.website && (
                    <a
                      href={org.website}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1"
                    >
                      {websiteLabel(org.website)}
                      <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  )}
                </>
              }
              actions={
                canEdit && (
                  <>
                    <Button variant="quiet" onClick={() => setEditing(true)}>
                      <Pencil /> Edit
                    </Button>
                    <Button variant="quiet" onClick={() => setDeleting(true)}>
                      <Trash2 /> Delete
                    </Button>
                  </>
                )
              }
            >
              <Figures>
                <Figure label="Open value">{formatMoney(org.open_value)}</Figure>
                <Figure label="Expected revenue">{formatMoney(org.expected_revenue)}</Figure>
                <Figure label="Revenue won (all time)">{formatMoney(org.revenue_won)}</Figure>
              </Figures>
            </RecordHeader>

            {org.notes && (
              <Panel title="Notes" labelledBy="org-notes">
                <p className="whitespace-pre-line">{org.notes}</p>
              </Panel>
            )}

            <Panel
              title="Contacts"
              count={org.contacts.length}
              labelledBy="org-contacts"
              action={
                canEdit && (
                  <Button variant="quiet" size="sm" onClick={() => setAddingContact(true)}>
                    <Plus /> Add contact
                  </Button>
                )
              }
            >
              {org.contacts.length === 0 ? (
                <p className="text-muted-ink">No contacts yet.</p>
              ) : (
                <MiniTable head={['Name', 'Job title', 'Status', 'Email']}>
                  {org.contacts.map((contact) => (
                    <tr key={contact.id} className="border-b border-grid last:border-b-0">
                      <td className="py-2.5">
                        <Link to={`/contacts/${contact.id}`} className="font-medium">
                          {contact.name}
                        </Link>
                      </td>
                      <td className="py-2.5 pl-3">{contact.job_title}</td>
                      <td className="py-2.5 pl-3">
                        <StatusBadge status={contact.status} />
                      </td>
                      <td className="py-2.5 pl-3">
                        {contact.email && <a href={`mailto:${contact.email}`}>{contact.email}</a>}
                      </td>
                    </tr>
                  ))}
                </MiniTable>
              )}
            </Panel>

            <Panel
              title="Deals"
              count={org.deals.length}
              labelledBy="org-deals"
              action={
                canEdit && (
                  <Button variant="quiet" size="sm" onClick={() => setAddingDeal(true)}>
                    <Plus /> Add deal
                  </Button>
                )
              }
            >
              {org.deals.length === 0 ? (
                <p className="text-muted-ink">No deals yet.</p>
              ) : (
                <DealRows deals={org.deals} />
              )}
            </Panel>
          </>
        }
        aside={<RecordTimeline kind="organizations" id={org.id} />}
      />
      {canEdit && (
        <>
          <OrganizationForm open={editing} onOpenChange={setEditing} organization={org} />
          <ContactForm open={addingContact} onOpenChange={setAddingContact} defaults={{ organizationId: org.id }} />
          <DealForm open={addingDeal} onOpenChange={setAddingDeal} defaults={{ organizationId: org.id }} />
          <DeleteRecordDialog
            kind="organization"
            id={org.id}
            name={org.name}
            open={deleting}
            onOpenChange={setDeleting}
            onDeleted={() => navigate('/organizations')}
          />
        </>
      )}
    </>
  )
}
