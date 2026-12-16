import { FileText, Mail, Phone, UserCheck, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { STAGE_COLORS } from '@/lib/deals'
import type { ActivityType, Stage } from '@/lib/types'
import { cn } from '@/lib/utils'

const ICONS: Record<ActivityType, LucideIcon> = { note: FileText, call: Phone, email: Mail }

export function ActivityIcon({ type, className }: { type: ActivityType; className?: string }) {
  const Icon = ICONS[type]
  return <Icon className={className} aria-hidden />
}

function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid size-7 shrink-0 place-items-center rounded-control bg-page text-muted-ink', className)}
    >
      {children}
    </span>
  )
}

/**
 * The mark at the start of a timeline or recent-activity entry, as in the mockup: an activity's
 * icon in neutral ink, a stage change's dot in the new stage's colour, or the customer icon.
 */
export function EntryMark({
  type,
  stage,
  customer,
}: {
  type?: ActivityType
  stage?: Stage | null
  customer?: boolean
}) {
  if (customer)
    return (
      <Tile className="bg-sea-green-pale text-sea-green-ink">
        <UserCheck className="size-3.5" />
      </Tile>
    )
  if (stage)
    return (
      <Tile>
        <span className="size-[9px] rounded-full" style={{ background: STAGE_COLORS[stage].solid }} />
      </Tile>
    )
  return <Tile>{type && <ActivityIcon type={type} className="size-3.5" />}</Tile>
}
