import { DealsClosedChart } from '@/components/dashboard/DealsClosedChart'
import { FollowUpsPanel } from '@/components/dashboard/FollowUpsPanel'
import { FunnelPanel } from '@/components/dashboard/FunnelPanel'
import { OpenPipelinePanel } from '@/components/dashboard/OpenPipelinePanel'
import { RecentActivityPanel } from '@/components/dashboard/RecentActivityPanel'
import { RevenueWonChart } from '@/components/dashboard/RevenueWonChart'
import { StatTiles } from '@/components/dashboard/StatTiles'
import { LoadError } from '@/components/layout/LoadError'
import { PageHeader } from '@/components/layout/PageHeader'
import { DashboardSkeleton } from '@/components/layout/Skeletons'
import { todayString } from '@/lib/dates'
import { formatDate } from '@/lib/format'
import { useDashboard } from '@/lib/queries'

/**
 * The dashboard, arranged as in the chosen mockup (spec 5.3): the four tiles; the open pipeline
 * beside the funnel; revenue won beside deals closed; follow-ups beside recent activity. Its query
 * reloads after any change in the app and when the tab comes back into view.
 */
export function DashboardPage() {
  const dashboard = useDashboard()
  const data = dashboard.data

  return (
    <>
      <PageHeader title="Dashboard" subtitle={formatDate(data?.today ?? todayString())} />
      {dashboard.isPending ? (
        <DashboardSkeleton />
      ) : dashboard.isError || !data ? (
        <LoadError what="the dashboard" onRetry={() => dashboard.refetch()} />
      ) : (
        <div className="grid gap-6">
          <StatTiles data={data} />
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6">
            <OpenPipelinePanel data={data} />
            <FunnelPanel data={data} />
          </div>
          <div className="grid grid-cols-2 gap-6">
            <RevenueWonChart data={data} />
            <DealsClosedChart data={data} />
          </div>
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6">
            <FollowUpsPanel followUps={data.follow_ups} />
            <RecentActivityPanel entries={data.recent_activity} />
          </div>
        </div>
      )}
    </>
  )
}
