// Grey placeholder shapes in the layout of the content, shown while it loads (spec 5.10).

import { cn } from '@/lib/utils'

export function Bone({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-control bg-quiet', className)} />
}

function Loading({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={className}>
      {children}
    </div>
  )
}

export function HeaderSkeleton() {
  return (
    <div className="mb-6 flex items-end gap-4">
      <div className="space-y-2">
        <Bone className="h-8 w-56" />
        <Bone className="h-4 w-32" />
      </div>
      <Bone className="ml-auto h-[38px] w-32" />
    </div>
  )
}

export function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Loading className="rounded-panel bg-surface p-6">
      <Bone className="mb-5 h-[38px] w-80" />
      <div className="space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Bone key={i} className="h-6 w-full" />
        ))}
      </div>
    </Loading>
  )
}

export function RecordSkeleton() {
  return (
    <Loading className="grid grid-cols-[minmax(0,1fr)_420px] gap-6">
      <div className="space-y-6">
        <div className="rounded-panel bg-surface p-6">
          <Bone className="h-8 w-72" />
          <Bone className="mt-3 h-4 w-48" />
          <div className="mt-6 grid grid-cols-3 gap-6">
            <Bone className="h-12" />
            <Bone className="h-12" />
            <Bone className="h-12" />
          </div>
        </div>
        <div className="space-y-3 rounded-panel bg-surface p-6">
          {Array.from({ length: 5 }, (_, i) => (
            <Bone key={i} className="h-6 w-full" />
          ))}
        </div>
      </div>
      <div className="space-y-4 rounded-panel bg-surface p-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Bone key={i} className="h-12 w-full" />
        ))}
      </div>
    </Loading>
  )
}

export function DashboardSkeleton() {
  return (
    <Loading className="space-y-6">
      <div className="grid grid-cols-4 gap-6">
        {Array.from({ length: 4 }, (_, i) => (
          <Bone key={i} className="h-[148px] rounded-panel bg-surface" />
        ))}
      </div>
      <div className="grid grid-cols-5 gap-6">
        <Bone className="col-span-3 h-80 rounded-panel bg-surface" />
        <Bone className="col-span-2 h-80 rounded-panel bg-surface" />
      </div>
      <div className="grid grid-cols-2 gap-6">
        <Bone className="h-80 rounded-panel bg-surface" />
        <Bone className="h-80 rounded-panel bg-surface" />
      </div>
    </Loading>
  )
}

export function BoardSkeleton() {
  return (
    <Loading className="grid min-h-0 flex-1 grid-cols-6 gap-4">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="space-y-3">
          <Bone className="h-[118px] rounded-card bg-surface" />
          {Array.from({ length: 4 - (i % 3) }, (_, j) => (
            <Bone key={j} className="h-[120px] rounded-card bg-surface" />
          ))}
        </div>
      ))}
    </Loading>
  )
}
