import { Check } from 'lucide-react'
import { OPEN_STAGES, STAGE_COLORS, STAGE_NAMES } from '@/lib/deals'
import type { Stage } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * New, Qualified, Proposal, Negotiation, then Won or Lost, with the current stage marked (spec 5.6).
 * For display only: the stage is changed on the board or in the edit form.
 */
export function StageTrack({ stage }: { stage: Stage }) {
  const last: Stage | null = stage === 'won' || stage === 'lost' ? stage : null
  const steps: { key: string; stage: Stage | null; label: string }[] = [
    ...OPEN_STAGES.map((s) => ({ key: s, stage: s as Stage | null, label: STAGE_NAMES[s] })),
    { key: 'closed', stage: last, label: last ? STAGE_NAMES[last] : 'Won or Lost' },
  ]
  const currentIndex = last ? steps.length - 1 : OPEN_STAGES.indexOf(stage)

  return (
    <ol aria-label="Stage" className="mt-6 grid grid-cols-5 gap-2">
      {steps.map((step, index) => {
        const current = index === currentIndex
        const reached = stage === 'lost' ? current : index <= currentIndex
        const color = step.stage ? STAGE_COLORS[step.stage] : null
        return (
          <li key={step.key} aria-current={current ? 'step' : undefined} className="min-w-0">
            <div
              className="h-1.5 rounded-full"
              style={{ background: reached && color ? color.solid : 'var(--quiet)' }}
            />
            <div
              className={cn(
                'mt-2 flex items-center gap-1.5 text-xs',
                current ? 'font-semibold text-ink' : 'text-muted-ink',
              )}
            >
              {reached && !current && <Check className="size-3.5 text-sea-green-ink" aria-hidden />}
              <span className="truncate">{step.label}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
