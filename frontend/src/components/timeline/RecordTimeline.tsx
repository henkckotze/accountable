import { Panel } from '@/components/record/parts'
import type { RecordKind } from '@/lib/queries'
import { LogActivity } from './LogActivity'
import { Timeline } from './Timeline'

/**
 * The record's timeline, in the column on the right. Contacts and deals have Log activity at the
 * top; an organization doesn't, because activities are logged on a contact or a deal (spec 5.4).
 */
export function RecordTimeline({ kind, id, canLog }: { kind: RecordKind; id: number; canLog?: boolean }) {
  return (
    <Panel title="Timeline" labelledBy="timeline-heading">
      {canLog && <LogActivity key={`${kind}-${id}`} target={kind === 'deals' ? { deal_id: id } : { contact_id: id }} />}
      <Timeline kind={kind} id={id} />
    </Panel>
  )
}
