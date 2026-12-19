import { toast } from 'sonner'
import { DeleteDialogView } from '@/components/common/DeleteDialog'
import { alreadyShown, ConflictError } from '@/lib/api'
import type { User } from '@/lib/types'
import { useDeleteUser } from '@/lib/users'

type Props = {
  user: User
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Asks before deleting a user, with one text for someone who has signed in and one for someone who hasn't. */
export function DeleteUserDialog({ user, open, onOpenChange }: Props) {
  const remove = useDeleteUser()

  function confirm() {
    remove.mutate(user.id, {
      onSuccess: () => {
        toast('User deleted')
        onOpenChange(false)
      },
      onError: (error) => {
        if (error instanceof ConflictError) toast.error(error.message)
        else if (!alreadyShown(error)) toast.error("Couldn't delete the user. Try again.")
      },
    })
  }

  return (
    <DeleteDialogView
      open={open}
      onOpenChange={onOpenChange}
      target={{ kind: 'user', name: user.name ?? user.email, signedIn: user.signed_in }}
      pending={remove.isPending}
      onConfirm={confirm}
    />
  )
}
