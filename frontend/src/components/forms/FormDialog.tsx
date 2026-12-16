import { createContext, useContext, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** The open dialog's element, so pickers and calendars render inside it and scroll normally. */
const DialogElement = createContext<HTMLElement | null>(null)
export const useDialogElement = () => useContext(DialogElement)

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** "New deal" or "Edit deal". */
  title: string
  /** Read out by screen readers; every dialog has one. */
  description: string
  /** "Add deal" or "Save changes". */
  submitLabel: string
  pending?: boolean
  /** A problem with the whole form, such as a failed save. */
  formError?: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  /** The id of the field the cursor starts in when the dialog opens, such as the name. */
  initialFocus: string
  children: ReactNode
  className?: string
}

/**
 * Adding and editing use the same form, in a dialog (spec 5.8). Enter saves (except in a text box
 * with several lines) and Esc closes.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  pending,
  formError,
  onSubmit,
  initialFocus,
  children,
  className,
}: Props) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        ref={setElement}
        onOpenAutoFocus={(event) => {
          // The form knows which field the user starts with; the dialog would take its first control.
          event.preventDefault()
          document.getElementById(initialFocus)?.focus()
        }}
        className={cn('sm:max-w-[520px]', className)}
      >
        <DialogElement.Provider value={element}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className="sr-only">{description}</DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={onSubmit} className="grid gap-5">
            <div className="grid gap-4">{children}</div>
            {formError && (
              <p role="alert" className="text-sm font-medium text-raspberry-ink">
                {formError}
              </p>
            )}
            <DialogFooter className="gap-3">
              <Button variant="quiet" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </DialogElement.Provider>
      </DialogContent>
    </Dialog>
  )
}
