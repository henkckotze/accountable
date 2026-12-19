import { Mail, Pencil, Phone, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { StatusBadge } from '@/components/common/badges'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { ContactForm } from '@/components/forms/ContactForm'
import { DealForm } from '@/components/forms/DealForm'
import { LoadError } from '@/components/layout/LoadError'
import { NotFound } from '@/components/layout/NotFound'
import { RecordSkeleton } from '@/components/layout/Skeletons'
import { DealRows } from '@/components/record/DealRows'
import { AddedBy } from '@/components/record/AddedBy'
import { Panel, RecordHeader, RecordLayout } from '@/components/record/parts'
import { RecordTimeline } from '@/components/timeline/RecordTimeline'
import { Button } from '@/components/ui/button'
import { NotFoundError } from '@/lib/api'
import { parseId, telHref } from '@/lib/display'
import { useContact } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { ContactDetail } from '@/lib/types'

/** The phone number as a tel: link (spec 2), or as plain text when it has nothing to dial. */
function PhoneLink({ phone }: { phone: string }) {
  const href = telHref(phone)
  const content = (
    <>
      <Phone className="size-3.5" aria-hidden />
      {phone}
    </>
  )
  return href ? (
    <a href={href} className="inline-flex items-center gap-1.5">
      {content}
    </a>
  ) : (
    <span className="inline-flex items-center gap-1.5">{content}</span>
  )
}

/** The line under the name: job title at organization, email address and phone number, where there are any. */
function ContactDetails({ person }: { person: ContactDetail }) {
  return (
    <>
      {(person.job_title || person.organization) && (
        <span>
          {person.job_title}
          {person.job_title && person.organization && ' at '}
          {person.organization && (
            <Link to={`/organizations/${person.organization.id}`}>{person.organization.name}</Link>
          )}
        </span>
      )}
      {person.email && (
        <a href={`mailto:${person.email}`} className="inline-flex items-center gap-1.5">
          <Mail className="size-3.5" aria-hidden />
          {person.email}
        </a>
      )}
      {person.phone && <PhoneLink phone={person.phone} />}
    </>
  )
}

export function ContactPage() {
  const id = parseId(useParams().id)
  const contact = useContact(id)
  const canEdit = useCanEdit()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [addingDeal, setAddingDeal] = useState(false)

  if (Number.isNaN(id) || contact.error instanceof NotFoundError) return <NotFound kind="contact" />
  if (contact.isPending) return <RecordSkeleton />
  if (contact.isError) return <LoadError what="this contact" onRetry={() => contact.refetch()} />

  const person = contact.data

  return (
    <>
      <RecordLayout
        main={
          <>
            <RecordHeader
              title={person.name}
              addedBy={<AddedBy {...person} />}
              badges={<StatusBadge status={person.status} />}
              details={<ContactDetails person={person} />}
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
            />
            <Panel
              title="Deals"
              count={person.deals.length}
              labelledBy="contact-deals"
              action={
                canEdit && (
                  <Button variant="quiet" size="sm" onClick={() => setAddingDeal(true)}>
                    <Plus /> Add deal
                  </Button>
                )
              }
            >
              {person.deals.length === 0 ? (
                <p className="text-muted-ink">No deals where {person.name} is the main contact.</p>
              ) : (
                <DealRows deals={person.deals} />
              )}
            </Panel>
          </>
        }
        aside={<RecordTimeline kind="contacts" id={person.id} canLog />}
      />
      {canEdit && (
        <>
          <ContactForm open={editing} onOpenChange={setEditing} contact={person} />
          <DealForm
            open={addingDeal}
            onOpenChange={setAddingDeal}
            defaults={{ mainContactId: person.id, organizationId: person.organization_id }}
          />
          <DeleteRecordDialog
            kind="contact"
            id={person.id}
            name={person.name}
            open={deleting}
            onOpenChange={setDeleting}
            onDeleted={() => navigate('/contacts')}
          />
        </>
      )}
    </>
  )
}
