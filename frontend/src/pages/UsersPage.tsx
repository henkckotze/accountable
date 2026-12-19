import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { IconAction } from '@/components/common/IconAction'
import { RoleBadge } from '@/components/common/badges'
import { HeaderSkeleton, TableSkeleton } from '@/components/layout/Skeletons'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { DeleteUserDialog } from '@/components/users/DeleteUserDialog'
import { NewUserDialog } from '@/components/users/NewUserDialog'
import { RoleMenu } from '@/components/users/RoleMenu'
import { formatCount, formatDayOf } from '@/lib/format'
import { useMe } from '@/lib/me'
import type { User } from '@/lib/types'
import { useUsers } from '@/lib/users'

const NOTE = "Accounts are made in Supabase's dashboard. A person's role here decides what they can do in Accountable."
const HEADERS = ['Name', 'Email', 'Role', 'Added']
const CELL = 'px-3 py-2.5 first:pl-0'

type RowProps = {
  user: User
  you: boolean
  /** You're the only admin, so your own role can't change. */
  onlyAdmin: boolean
  onDelete: (user: User) => void
}

function UserRow({ user, you, onlyAdmin, onDelete }: RowProps) {
  const name = user.name ?? user.email
  return (
    <tr className="border-b border-grid last:border-b-0" data-user-id={user.id}>
      <td className={CELL}>
        {/* Spaces between the parts, so a screen reader reads "Maya Ortiz You", not "Maya OrtizYou". */}
        <span className="mr-1 font-medium">{name}</span>
        {you && (
          <>
            {' '}
            <span className="text-muted-ink">You</span>
          </>
        )}
        {!user.signed_in && (
          <>
            {' '}
            <span className="text-muted-ink">Not signed in yet</span>
          </>
        )}
      </td>
      <td className={CELL}>{user.email}</td>
      <td className={CELL}>
        <RoleBadge role={user.role} />
      </td>
      <td className={`${CELL} whitespace-nowrap`} data-figure="date">
        {formatDayOf(user.added_at)}
      </td>
      <td className="py-1.5 pr-0 text-right whitespace-nowrap">
        <RoleMenu user={user} locked={you && onlyAdmin} />
        <IconAction
          label={`Delete ${name}`}
          tip={you ? "You can't delete yourself." : 'Delete'}
          disabled={you}
          onClick={() => onDelete(user)}
        >
          <Trash2 />
        </IconAction>
      </td>
    </tr>
  )
}

/** The Users page, for admins (RBAC.md, The Users page): everyone who can use Accountable, and their roles. */
export function UsersPage() {
  const users = useUsers()
  const me = useMe().data
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<User | null>(null)

  if (users.isPending) {
    return (
      <>
        <HeaderSkeleton />
        <TableSkeleton rows={5} />
      </>
    )
  }
  if (users.isError) return <LoadError what="the users" onRetry={() => users.refetch()} />

  // Pending entries aren't users yet, so they don't count as admins (backend people._admin_count).
  const admins = users.data.filter((user) => user.role === 'admin' && user.signed_in).length
  return (
    <>
      <PageHeader
        title="Users"
        count={formatCount(users.data.length)}
        subtitle={NOTE}
        action={
          <Button onClick={() => setAdding(true)}>
            <Plus /> New user
          </Button>
        }
      />
      <div className="rounded-panel bg-surface p-6">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-grid">
                {HEADERS.map((header) => (
                  <th
                    key={header}
                    scope="col"
                    className="px-3 pb-3 text-left text-xs font-medium whitespace-nowrap text-muted-ink first:pl-0"
                  >
                    {header}
                  </th>
                ))}
                <th scope="col" className="w-[72px] pb-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  you={user.id === me?.id}
                  onlyAdmin={admins === 1}
                  onDelete={setDeleting}
                />
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <NewUserDialog open={adding} onOpenChange={setAdding} />
      {deleting && <DeleteUserDialog user={deleting} open onOpenChange={(open) => !open && setDeleting(null)} />}
    </>
  )
}
