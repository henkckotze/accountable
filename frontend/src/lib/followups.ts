// Follow-up states (spec 3): overdue before today, due soon from today to 7 days after it.

import { addDays } from './dates'

export type FollowUpState = 'none' | 'done' | 'overdue' | 'due_soon' | 'later'

export function followUpState(date: string | null, done: boolean, today: string): FollowUpState {
  if (!date) return 'none'
  if (done) return 'done'
  if (date < today) return 'overdue'
  if (date <= addDays(today, 7)) return 'due_soon'
  return 'later'
}
