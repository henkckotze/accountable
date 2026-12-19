import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DeleteDialogView } from '@/components/common/DeleteDialog'
import { ActivityForm } from '@/components/forms/ActivityForm'
import { Bone } from '@/components/layout/Skeletons'
import { Button } from '@/components/ui/button'
import { ACTIVITY_NAMES } from '@/lib/activities'
import { alreadyShown } from '@/lib/api'
import { todayString } from '@/lib/dates'
import { useDeleteActivity, useTimeline, type RecordKind } from '@/lib/queries'
import { useCanEdit } from '@/lib/roles'
import type { Activity } from '@/lib/types'
import { TimelineEntry } from './TimelineEntry'

/** A record's timeline: newest first, 50 at a time, with "Show more" for the rest (spec 3, Timelines).
 * Read only people see the entries without Edit and Delete. */
export function Timeline({ kind, id }: { kind: RecordKind; id: number }) {
  const timeline = useTimeline(kind, id)
  const canEdit = useCanEdit()
  const entries = useMemo(() => timeline.data?.pages.flatMap((page) => page.entries) ?? [], [timeline.data])
  const place = useMemo(() => ({ kind, id }), [kind, id])
  const today = todayString()
  const [editing, setEditing] = useState<Activity | null>(null)
  const [deleting, setDeleting] = useState<Activity | null>(null)
  const remove = useDeleteActivity()
  const edit = useCallback((activity: Activity) => setEditing(activity), [])
  const askDelete = useCallback((activity: Activity) => setDeleting(activity), [])

  function confirmDelete() {
    if (!deleting) return
    const name = ACTIVITY_NAMES[deleting.type]
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast(`${name} deleted`)
        setDeleting(null)
      },
      onError: (error) => {
        if (!alreadyShown(error)) toast.error(`Couldn't delete the ${name.toLowerCase()}. Try again.`)
      },
    })
  }

  if (timeline.isPending) {
    return (
      <div className="grid gap-5 py-3" aria-hidden>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Bone className="size-8 rounded-full" />
            <div className="grid flex-1 gap-2">
              <Bone className="h-4 w-4/5" />
              <Bone className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (timeline.isError) {
    return (
      <div className="py-4 text-sm">
        <p>Couldn&apos;t load the timeline.</p>
        <Button variant="quiet" size="sm" className="mt-3" onClick={() => timeline.refetch()}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <>
      {entries.length === 0 ? (
        <p className="py-3 text-sm text-muted-ink">No activity yet.</p>
      ) : (
        <ol className="divide-y divide-grid" aria-label="Timeline entries">
          {entries.map((entry) => (
            <TimelineEntry
              key={entry.key}
              entry={entry}
              place={place}
              today={today}
              onEdit={canEdit ? edit : undefined}
              onDelete={canEdit ? askDelete : undefined}
            />
          ))}
        </ol>
      )}
      {timeline.hasNextPage && (
        <Button
          variant="quiet"
          className="mt-3 w-full"
          disabled={timeline.isFetchingNextPage}
          onClick={() => timeline.fetchNextPage()}
        >
          {timeline.isFetchingNextPage ? 'Loading' : 'Show more'}
        </Button>
      )}
      {canEdit && (
        <ActivityForm
          open={editing !== null}
          onOpenChange={(open) => !open && setEditing(null)}
          activity={editing ?? undefined}
        />
      )}
      {canEdit && deleting && (
        <DeleteDialogView
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          target={{ kind: 'activity', type: deleting.type }}
          pending={remove.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </>
  )
}
