// Every delete asks first, and says what happens to linked records (spec 3, Deleting).

import { Link } from 'react-router'
import { toast } from 'sonner'
import { alreadyShown, BlockedError } from '@/lib/api'
import { useDeleteImpact, useDeleteRecord, type RecordKind } from '@/lib/queries'
import type { ActivityType, ContactImpact, DealImpact, OrganizationImpact, Ref } from '@/lib/types'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useState } from 'react'

function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`
}

export type DeleteTarget =
  | { kind: 'organization'; name: string; impact?: OrganizationImpact }
  | { kind: 'contact'; name: string; impact?: ContactImpact }
  | { kind: 'deal'; name: string; impact?: DealImpact }
  | { kind: 'activity'; type: ActivityType }
  | { kind: 'user'; name: string; signedIn: boolean }

/** What happens to an organization's contacts and deals, or null when it has none. */
function organizationConsequence(impact: OrganizationImpact | undefined): string | null {
  const { contacts = 0, deals = 0 } = impact ?? {}
  const parts = [
    contacts ? plural(contacts, 'contact', 'contacts') : null,
    deals ? plural(deals, 'deal', 'deals') : null,
  ].filter(Boolean)
  return parts.length ? `Its ${parts.join(' and ')} will be kept, with no organization.` : null
}

const USER_CONSEQUENCE = {
  signedIn:
    "They won't be able to use Accountable any more. Their name stays on the records they added. Remove their account in Supabase's dashboard too.",
  notYet: "They haven't signed in yet. If they have an account in Supabase, they'll start as Read only when they do.",
}

/** The question and what happens to linked records. Null consequence: there's nothing linked to mention. */
export function deleteText(target: DeleteTarget): { question: string; consequence: string | null } {
  switch (target.kind) {
    case 'organization':
      return { question: `Delete ${target.name}?`, consequence: organizationConsequence(target.impact) }
    case 'contact':
    case 'deal': {
      const count = target.impact?.activities ?? 0
      return {
        question: `Delete ${target.name}?`,
        consequence: count
          ? `The ${plural(count, 'activity', 'activities')} logged on this ${target.kind} will be deleted too.`
          : null,
      }
    }
    case 'activity':
      return { question: `Delete this ${target.type}?`, consequence: null }
    case 'user':
      return {
        question: `Delete ${target.name}?`,
        consequence: target.signedIn ? USER_CONSEQUENCE.signedIn : USER_CONSEQUENCE.notYet,
      }
  }
}

/** A deleted user can be added back (RBAC.md, Adding a user), so only a record's delete is for good. */
const forGood = (target: DeleteTarget) => target.kind !== 'user'

type ViewProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: DeleteTarget
  /** The contact is the main contact on these deals, so it can't be deleted yet. */
  blockedBy?: Ref[]
  /** The counts are still loading. */
  loading?: boolean
  pending?: boolean
  onConfirm: () => void
}

/** The dialog itself: the texts, the blocked version with only Close, and the buttons. */
export function DeleteDialogView({ open, onOpenChange, target, blockedBy, loading, pending, onConfirm }: ViewProps) {
  const blocked = target.kind === 'contact' && blockedBy && blockedBy.length > 0
  const { question, consequence } = deleteText(target)

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        {blocked ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{target.name} is the main contact on these deals.</AlertDialogTitle>
              <AlertDialogDescription>
                Give each one another main contact before deleting this contact.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <ul className="space-y-1.5 rounded-card bg-page px-4 py-3">
              {blockedBy.map((deal) => (
                <li key={deal.id}>
                  <Link to={`/deals/${deal.id}`} className="font-medium" onClick={() => onOpenChange(false)}>
                    {deal.name}
                  </Link>
                </li>
              ))}
            </ul>
            <AlertDialogFooter>
              <AlertDialogCancel variant="quiet">Close</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{question}</AlertDialogTitle>
              <AlertDialogDescription>
                {loading
                  ? 'Checking what else this affects.'
                  : [consequence, forGood(target) && "This can't be undone."].filter(Boolean).join(' ')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel variant="quiet">Cancel</AlertDialogCancel>
              <Button variant="destructive" disabled={loading || pending} onClick={onConfirm}>
                {target.kind === 'user' ? 'Delete user' : 'Delete'}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}

const KIND_OF: Record<'organization' | 'contact' | 'deal', RecordKind> = {
  organization: 'organizations',
  contact: 'contacts',
  deal: 'deals',
}
const DELETED: Record<'organization' | 'contact' | 'deal', string> = {
  organization: 'Organization deleted',
  contact: 'Contact deleted',
  deal: 'Deal deleted',
}

type RecordProps = {
  kind: 'organization' | 'contact' | 'deal'
  id: number
  name: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** After the delete, such as going back to the list. */
  onDeleted?: () => void
}

/** Loads the delete's impact when it opens, deletes, says so, and handles a contact that turns out blocked. */
export function DeleteRecordDialog({ kind, id, name, open, onOpenChange, onDeleted }: RecordProps) {
  const impact = useDeleteImpact<OrganizationImpact | ContactImpact | DealImpact>(KIND_OF[kind], id, open)
  const remove = useDeleteRecord(KIND_OF[kind])
  const [blockedLate, setBlockedLate] = useState<Ref[] | null>(null)

  const data = impact.data
  const blockedBy =
    blockedLate ?? (kind === 'contact' ? (data as ContactImpact | undefined)?.blocking_deals : undefined)
  const target = { kind, name, impact: data } as DeleteTarget

  function changeOpen(next: boolean) {
    if (!next) setBlockedLate(null)
    onOpenChange(next)
  }

  function confirm() {
    remove.mutate(id, {
      onSuccess: () => {
        toast(DELETED[kind])
        changeOpen(false)
        onDeleted?.()
      },
      onError: (error) => {
        if (error instanceof BlockedError) setBlockedLate(error.deals)
        else if (!alreadyShown(error)) toast.error(`Couldn't delete the ${kind}. Try again.`)
      },
    })
  }

  return (
    <DeleteDialogView
      open={open}
      onOpenChange={changeOpen}
      target={target}
      blockedBy={blockedBy}
      loading={impact.isPending}
      pending={remove.isPending}
      onConfirm={confirm}
    />
  )
}
