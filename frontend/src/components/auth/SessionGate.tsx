import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { onSessionChange, SESSION_ENDED, type SessionState } from '@/lib/auth'
import { SignInScreen } from './SignInScreen'

/**
 * Shows the sign-in screen until there's a session, then the app at the address the person opened.
 * When the session ends, in this tab or another, the data that was on screen is cleared from the browser.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<SessionState | null>(null)

  useEffect(
    () =>
      onSessionChange((next) => {
        if (!next.signedIn) queryClient.clear()
        setSession(next)
      }),
    [queryClient],
  )

  if (session === null) return null // the session is read from storage at once
  if (!session.signedIn) return <SignInScreen notice={session.ended ? SESSION_ENDED : undefined} />
  return children
}
