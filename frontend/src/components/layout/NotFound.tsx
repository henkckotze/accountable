import { Link } from 'react-router'

const LISTS = {
  organization: { path: '/organizations', label: 'Back to organizations' },
  contact: { path: '/contacts', label: 'Back to contacts' },
  deal: { path: '/deals', label: 'Back to deals' },
} as const

/** "This deal doesn't exist. It may have been deleted." with a link back to the list (spec 5.1). */
export function NotFound({ kind }: { kind: keyof typeof LISTS }) {
  const list = LISTS[kind]
  return (
    <div className="mx-auto mt-16 max-w-md rounded-panel bg-surface p-8 text-center">
      <h1 className="text-lg font-semibold">This {kind} doesn&apos;t exist. It may have been deleted.</h1>
      <Link to={list.path} className="mt-4 inline-block font-medium">
        {list.label}
      </Link>
    </div>
  )
}

/** For addresses that aren't in the app at all. */
export function PageNotFound() {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-panel bg-surface p-8 text-center">
      <h1 className="text-lg font-semibold">This page doesn&apos;t exist.</h1>
      <Link to="/" className="mt-4 inline-block font-medium">
        Go to the dashboard
      </Link>
    </div>
  )
}
