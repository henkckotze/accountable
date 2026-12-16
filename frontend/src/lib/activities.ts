// The three kinds of activity and their names. They have icons but no colours of their own, so
// colour keeps its meanings of stage, status and alert (spec 6, Colours).

import type { ActivityType } from './types'

export const ACTIVITY_TYPES: ActivityType[] = ['note', 'call', 'email']

export const ACTIVITY_NAMES: Record<ActivityType, string> = { note: 'Note', call: 'Call', email: 'Email' }
