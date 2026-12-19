import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { LateLabel, StageBadge } from '@/components/common/badges'
import { CloseDate } from '@/components/common/CloseDate'
import { DeleteRecordDialog } from '@/components/common/DeleteDialog'
import { DealForm } from '@/components/forms/DealForm'
import { LoadError } from '@/components/layout/LoadError'
import { NotFound } from '@/components/layout/NotFound'
import { RecordSkeleton } from '@/components/layout/Skeletons'
import { AddedBy } from '@/components/record/AddedBy'
import { Figure, Figures, RecordHeader, RecordLayout } from '@/components/record/parts'
import { StageTrack } from '@/components/record/StageTrack'
import { RecordTimeline } from '@/components/timeline/RecordTimeline'
import { Button } from '@/components/ui/button'
import { NotFoundError } from '@/lib/api'
import { todayString } from '@/lib/dates'
import { expectedRevenue, isLate } from '@/lib/deals'
import { parseId } from '@/lib/display'
import { formatMoney, formatPercent } from '@/lib/format'
import { useDeal } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'

export function DealPage() {
  const id = parseId(useParams().id)
  const query = useDeal(id)
  const canEdit = useCanEdit()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (Number.isNaN(id) || query.error instanceof NotFoundError) return <NotFound kind="deal" />
  if (query.isPending) return <RecordSkeleton />
  if (query.isError) return <LoadError what="this deal" onRetry={() => query.refetch()} />

  const deal = query.data
  const late = isLate(deal.stage, deal.close_date, todayString())

  return (
    <>
      <RecordLayout
        main={
          <RecordHeader
            title={deal.name}
            addedBy={<AddedBy {...deal} />}
            badges={
              <>
                <StageBadge stage={deal.stage} />
                {late && <LateLabel />}
              </>
            }
            details={
              <>
                <span>
                  Organization:{' '}
                  {deal.organization ? (
                    <Link to={`/organizations/${deal.organization.id}`}>{deal.organization.name}</Link>
                  ) : (
                    'None'
                  )}
                </span>
                <span>
                  Main contact: <Link to={`/contacts/${deal.main_contact.id}`}>{deal.main_contact.name}</Link>
                </span>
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
            <StageTrack stage={deal.stage} />
            <Figures>
              <Figure label="Value">{formatMoney(deal.value)}</Figure>
              <Figure label="Probability">{formatPercent(deal.probability)}</Figure>
              <Figure label="Expected revenue">{formatMoney(expectedRevenue(deal.value, deal.probability))}</Figure>
              <Figure label="Close date" className="[&_dd]:font-sans [&_dd]:text-xl">
                <CloseDate deal={deal} />
              </Figure>
            </Figures>
          </RecordHeader>
        }
        aside={<RecordTimeline kind="deals" id={deal.id} canLog />}
      />
      {canEdit && (
        <>
          <DealForm open={editing} onOpenChange={setEditing} deal={deal} />
          <DeleteRecordDialog
            kind="deal"
            id={deal.id}
            name={deal.name}
            open={deleting}
            onOpenChange={setDeleting}
            onDeleted={() => navigate('/deals')}
          />
        </>
      )}
    </>
  )
}
