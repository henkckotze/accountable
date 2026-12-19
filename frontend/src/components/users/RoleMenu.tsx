import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { alreadyShown, ConflictError } from '@/lib/api'
import { ROLE_NAMES, ROLES } from '@/lib/roles'
import type { Role, User } from '@/lib/types'
import { useChangeRole } from '@/lib/users'

export const ONLY_ADMIN = "You're the only admin, so you can't change your own role."

type Props = {
  user: User
  /** Your own row while you're the only admin: the other roles can't be chosen (RBAC.md, Keeping an admin). */
  locked: boolean
}

/** Change role: the three roles, with a tick beside the current one. Choosing one saves it at once. */
export function RoleMenu({ user, locked }: Props) {
  const change = useChangeRole()
  const name = user.name ?? user.email

  function choose(value: string) {
    const role = value as Role
    if (role === user.role) return
    change.mutate(
      { id: user.id, role },
      {
        onSuccess: () => toast(`${name} is now ${ROLE_NAMES[role]}.`),
        onError: (error) => {
          // The server's safeguard, if another admin was demoted since the list loaded.
          if (error instanceof ConflictError) toast.error(error.message)
          else if (!alreadyShown(error)) toast.error("Couldn't change the role. Try again.")
        },
      },
    )
  }

  return (
    <DropdownMenu modal={false}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="icon" size="icon" aria-label={`Change role for ${name}`}>
              <ShieldCheck />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>Change role</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuRadioGroup value={user.role} onValueChange={choose}>
          {ROLES.map((role) => (
            <DropdownMenuRadioItem key={role} value={role} disabled={locked && role !== user.role}>
              {ROLE_NAMES[role]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {locked && <p className="px-2.5 pt-1.5 pb-1 text-xs text-muted-ink">{ONLY_ADMIN}</p>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
