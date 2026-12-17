import { Button } from '@/components/ui/button'

/** When a list or record couldn't be loaded, with a way to try again. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-panel bg-surface p-8 text-center">
      <p className="font-medium">Couldn&apos;t load {what}.</p>
      <Button variant="quiet" className="mt-4" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
