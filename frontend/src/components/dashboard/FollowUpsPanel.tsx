import { useQueryClient } from '@tanstack/react-query'
import { CircleDollarSign, User } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ActivityIcon } from '@/components/common/ActivityIcon'
import { Checkbox } from '@/components/ui/checkbox'
import { ACTIVITY_NAMES } from '@/lib/activities'
import { alreadyShown } from '@/lib/api'
import { formatCount, formatDate } from '@/lib/format'
import { keys, useUpdateActivity } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { Dashboard, FollowUp } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DashPanel } from './parts'

type Groups = Dashboard['follow_ups']

/** The record a follow-up belongs to, as a link: its deal, or its contact. */
function Related({ item }: { item: FollowUp }) {
  const deal = item.deal
  const target = deal
    ? { href: `/deals/${deal.id}`, name: deal.name, Icon: CircleDollarSign }
    : item.contact
      ? { href: `/contacts/${item.contact.id}`, name: item.contact.name, Icon: User }
      : null
  if (!target) return <span />
  return (
    <Link to={target.href} className="inline-flex min-w-0 items-center gap-1.5 text-cerulean-ink hover:underline">
      <target.Icon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{target.name}</span>
    </Link>
  )
}

/** One follow-up. Without onDone, for Read only people, it has no checkbox. */
function Item({ item, overdue, onDone }: { item: FollowUp; overdue: boolean; onDone?: (item: FollowUp) => void }) {
  return (
    <li
      className={cn(
        'grid gap-3 border-grid py-2.5 [&+&]:border-t',
        onDone ? 'grid-cols-[18px_minmax(0,1fr)]' : 'grid-cols-1',
      )}
      data-follow-up={item.id}
    >
      {onDone && (
        <Checkbox
          className="mt-0.5"
          aria-label={`Mark done: ${item.description}`}
          checked={false}
          onCheckedChange={() => onDone(item)}
        />
      )}
      <div className="min-w-0">
        <p className="flex min-w-0 items-center gap-2">
          <ActivityIcon type={item.type} className="size-3.5 shrink-0 text-muted-ink" />
          <span className="sr-only">{ACTIVITY_NAMES[item.type]}: </span>
          <span className="truncate font-medium">{item.description}</span>
        </p>
        <p className="mt-0.5 flex justify-between gap-3 pl-[22px] text-xs">
          <Related item={item} />
          <span
            className={cn('shrink-0 whitespace-nowrap', overdue ? 'font-medium text-raspberry-ink' : 'text-muted-ink')}
            data-figure="date"
          >
            {formatDate(item.follow_up_date)}
          </span>
        </p>
      </div>
    </li>
  )
}

function Group({
  title,
  items,
  overdue,
  empty,
  onDone,
}: {
  title: string
  items: FollowUp[]
  overdue: boolean
  empty: string
  onDone?: (item: FollowUp) => void
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <h3 className="mb-0.5 flex items-center gap-2 text-[13px] font-semibold">
        {title}
        <span
          className={cn(
            'num inline-grid h-[18px] min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold',
            overdue ? 'bg-alert text-white' : 'bg-page text-ink',
          )}
          data-figure="count"
        >
          {formatCount(items.length)}
        </span>
      </h3>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <Item key={item.id} item={item} overdue={overdue} onDone={onDone} />
          ))}
        </ul>
      ) : (
        <p className="py-2.5 text-sm text-muted-ink">{empty}</p>
      )}
    </section>
  )
}

/**
 * Overdue follow-ups, oldest first, beside those due in the next 7 days, soonest first (spec 5.3).
 * Ticking one removes it at once and offers Undo. Read only people see the items without checkboxes.
 */
export function FollowUpsPanel({ followUps }: { followUps: Groups }) {
  const client = useQueryClient()
  const update = useUpdateActivity()
  const onDone = useCanEdit() ? markDone : undefined

  function setDone(item: FollowUp, done: boolean) {
    update.mutate(
      { id: item.id, input: { follow_up_done: done } },
      {
        onSuccess: () => {
          if (done) toast('Follow-up marked done', { action: { label: 'Undo', onClick: () => setDone(item, false) } })
        },
        onError: (error) => {
          void client.invalidateQueries({ queryKey: keys.dashboard })
          if (alreadyShown(error)) return
          toast.error(done ? "Couldn't mark the follow-up done. Try again." : "Couldn't undo. Try again.")
        },
      },
    )
  }

  function markDone(item: FollowUp) {
    // Gone from the panel at once; the reload after the save confirms it.
    client.setQueryData<Dashboard>(
      keys.dashboard,
      (data) =>
        data && {
          ...data,
          follow_ups: {
            overdue: data.follow_ups.overdue.filter((f) => f.id !== item.id),
            due_soon: data.follow_ups.due_soon.filter((f) => f.id !== item.id),
          },
        },
    )
    setDone(item, true)
  }

  const nothing = followUps.overdue.length === 0 && followUps.due_soon.length === 0
  return (
    <DashPanel title="Follow-ups">
      {nothing ? (
        <p className="text-sm text-muted-ink">No follow-ups due in the next 7 days</p>
      ) : (
        <div className="grid grid-cols-2 gap-8">
          <Group title="Overdue" items={followUps.overdue} overdue empty="Nothing overdue." onDone={onDone} />
          <Group
            title="Next 7 days"
            items={followUps.due_soon}
            overdue={false}
            empty="Nothing due in the next 7 days."
            onDone={onDone}
          />
        </div>
      )}
    </DashPanel>
  )
}
