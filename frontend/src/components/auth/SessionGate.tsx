import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { onRoleRefused } from '@/lib/api'
import { END_MESSAGES, onSessionChange, type SessionState } from '@/lib/auth'
import { ME_KEY } from '@/lib/me'
import { SignInScreen } from './SignInScreen'

/**
 * Shows the sign-in screen until there's a session, then the app at the address the person opened.
 * When the session ends, in this tab or another, the data that was on screen is cleared from the browser.
 * When the server refuses something for the person's role, their role is loaded again, so the controls
 * they can't use go.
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

  useEffect(() => onRoleRefused(() => void queryClient.invalidateQueries({ queryKey: ME_KEY })), [queryClient])

  if (session === null) return null // the session is read from storage at once
  if (!session.signedIn) return <SignInScreen notice={session.ended ? END_MESSAGES[session.ended] : undefined} />
  return children
}
