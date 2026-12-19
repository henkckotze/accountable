// Badges: a pill in a pale tint of the colour, with a solid dot and ink text (spec 6).
// The Late and Overdue labels are solid, in the alert colour with white text, so they stand out from the badges.

import { STAGE_COLORS, STAGE_NAMES, STATUS_COLORS, STATUS_NAMES } from '@/lib/deals'
import { ROLE_COLORS, ROLE_NAMES } from '@/lib/roles'
import type { ContactStatus, Role, Stage } from '@/lib/types'
import { cn } from '@/lib/utils'

function Badge({ label, solid, pale, className }: { label: string; solid: string; pale: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 text-xs leading-[22px] font-medium whitespace-nowrap text-ink',
        className,
      )}
      style={{ background: pale }}
    >
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: solid }} />
      {label}
    </span>
  )
}

export function StageBadge({ stage, className }: { stage: Stage; className?: string }) {
  const color = STAGE_COLORS[stage]
  return <Badge label={STAGE_NAMES[stage]} solid={color.solid} pale={color.tint} className={className} />
}

export function StatusBadge({ status, className }: { status: ContactStatus; className?: string }) {
  const color = STATUS_COLORS[status]
  return <Badge label={STATUS_NAMES[status]} solid={color.solid} pale={color.tint} className={className} />
}

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const color = ROLE_COLORS[role]
  return <Badge label={ROLE_NAMES[role]} solid={color.solid} pale={color.tint} className={className} />
}

export function StageDot({ stage, className }: { stage: Stage; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-2.5 shrink-0 rounded-full', className)}
      style={{ background: STAGE_COLORS[stage].solid }}
    />
  )
}

/** "Late" or "Overdue", next to the date, never in place of it. */
export function LateLabel({ children = 'Late', className }: { children?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-block rounded-full bg-alert px-[7px] text-[11px] leading-[18px] font-semibold text-white',
        className,
      )}
    >
      {children}
    </span>
  )
}
