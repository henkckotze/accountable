import { Building2, CircleDollarSign, Kanban, LayoutDashboard, UserCog, Users } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import { useIsAdmin } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { Logo } from './Logo'
import { SearchBox } from './SearchBox'
import { UserMenu } from './UserMenu'

const SECTIONS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/organizations', label: 'Organizations', icon: Building2, end: false },
  { to: '/contacts', label: 'Contacts', icon: Users, end: false },
  { to: '/deals', label: 'Deals', icon: CircleDollarSign, end: false },
  { to: '/pipeline', label: 'Pipeline', icon: Kanban, end: false },
]

// Admins only (RBAC.md, The Users page): a sixth link that looks like the sections.
const USERS = { to: '/admin/users', label: 'Users', icon: UserCog, end: false }

export function TopBar() {
  const links = useIsAdmin() ? [...SECTIONS, USERS] : SECTIONS
  return (
    <header className="flex h-16 shrink-0 items-center gap-10 bg-midnight px-8">
      <Link
        to="/"
        className="flex items-center gap-2.5 text-lg font-bold tracking-[-0.01em] text-white hover:no-underline"
      >
        <Logo />
        Accountable
      </Link>
      <nav aria-label="Sections" className="flex gap-1">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-2 rounded-full px-3.5 font-medium transition-colors hover:no-underline',
                isActive
                  ? 'bg-sea-green font-semibold text-midnight'
                  : 'text-sea-mist hover:bg-white/8 hover:text-white',
              )
            }
          >
            <Icon className="size-4" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <SearchBox />
      <UserMenu />
    </header>
  )
}
