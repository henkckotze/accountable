import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { pageMode, switchMode, type Mode } from '@/lib/mode'

const LABELS: Record<Mode, string> = { light: 'Switch to dark mode', dark: 'Switch to light mode' }

/**
 * At the right end of the top bar: a moon in light mode, a sun in dark mode (spec 6, Dark mode). It
 * starts from the class on <html>, which the script in index.html set before the app loaded.
 */
export function ModeButton() {
  const [mode, setMode] = useState<Mode>(pageMode)
  const Icon = mode === 'dark' ? Sun : Moon

  function toggle() {
    const next = mode === 'dark' ? 'light' : 'dark'
    switchMode(next)
    setMode(next)
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          data-slot="mode-button"
          aria-label={LABELS[mode]}
          onClick={toggle}
          className="ml-auto grid size-9 shrink-0 place-items-center rounded-full text-sea-mist transition-colors hover:bg-white/8 hover:text-white"
        >
          <Icon className="size-4" aria-hidden="true" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{LABELS[mode]}</TooltipContent>
    </Tooltip>
  )
}
