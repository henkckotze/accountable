import { LogOut, UserPen } from 'lucide-react'
import { useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { signOut } from '@/lib/auth'
import { useMe } from '@/lib/me'
import { chooseTheme, THEMES, useTheme, type Theme } from '@/lib/mode'
import { initials } from '@/lib/people'
import { ROLE_NAMES } from '@/lib/roles'
import { NameDialog } from './NameDialog'

const THEME_LABELS: Record<Theme, string> = { light: 'Light', dark: 'Dark', system: 'System' }

/**
 * The round button at the right end of the top bar, with your initials, and the menu it opens: who you
 * are and your role, your name, the theme and signing out (common.md, Your menu).
 */
export function UserMenu() {
  const me = useMe().data
  const theme = useTheme()
  const [naming, setNaming] = useState(false)

  return (
    <>
      <DropdownMenu modal={false}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger
              data-slot="user-menu-button"
              aria-label="Your menu"
              className="ml-auto grid size-9 shrink-0 place-items-center rounded-full bg-sea-mist text-sm font-semibold text-midnight transition-colors outline-none hover:ring-2 hover:ring-white/30 focus-visible:ring-2 focus-visible:ring-sea-green focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
            >
              {me ? initials(me) : null}
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Your menu</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" aria-label="Your menu" className="w-64">
          {me && (
            <div className="px-2.5 pt-1.5 pb-2">
              {me.name && <p className="truncate text-sm font-semibold">{me.name}</p>}
              <p className="truncate text-sm text-muted-ink">{me.email}</p>
              {me.role && <p className="truncate text-sm text-muted-ink">{ROLE_NAMES[me.role]}</p>}
            </div>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setNaming(true)} disabled={!me}>
            <UserPen aria-hidden="true" />
            {me?.name ? 'Change your name' : 'Set your name'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel id="theme-label">Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            aria-labelledby="theme-label"
            value={theme}
            onValueChange={(value) => chooseTheme(value as Theme)}
          >
            {THEMES.map((choice) => (
              <DropdownMenuRadioItem key={choice} value={choice}>
                {THEME_LABELS[choice]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void signOut()}>
            <LogOut aria-hidden="true" />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <NameDialog open={naming} onOpenChange={setNaming} name={me?.name ?? null} />
    </>
  )
}
