import { Outlet } from 'react-router'
import { ServerBanner } from './ServerBanner'
import { TopBar } from './TopBar'

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <ServerBanner />
      <TopBar />
      <main className="flex min-h-0 flex-1 flex-col px-8 pt-7 pb-10">
        <Outlet />
      </main>
    </div>
  )
}
