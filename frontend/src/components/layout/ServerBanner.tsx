import { useQueryClient } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { onServerTrouble, serverIsUp } from '@/lib/api'

const CHECK_EVERY_MS = 5000

/**
 * When a request gets no answer or a server error, checks /api/health. If that fails too, shows the
 * spec 5.10 banner and checks again every 5 seconds; once the server answers, the banner goes and
 * everything on screen reloads.
 */
export function ServerBanner() {
  const [down, setDown] = useState(false)
  const checking = useRef(false)
  const client = useQueryClient()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false

    async function check() {
      if (checking.current || stopped) return
      checking.current = true
      const up = await serverIsUp()
      checking.current = false
      if (stopped) return
      if (up) {
        setDown((wasDown) => {
          if (wasDown) void client.invalidateQueries()
          return false
        })
      } else {
        setDown(true)
        clearTimeout(timer)
        timer = setTimeout(check, CHECK_EVERY_MS)
      }
    }

    const unsubscribe = onServerTrouble(() => void check())
    return () => {
      stopped = true
      clearTimeout(timer)
      unsubscribe()
    }
  }, [client])

  if (!down) return null
  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 bg-raspberry-ink px-8 py-2.5 text-sm font-medium text-white"
    >
      <TriangleAlert className="size-4" aria-hidden />
      Accountable isn&apos;t responding. Check that npm run dev is still running.
    </div>
  )
}
