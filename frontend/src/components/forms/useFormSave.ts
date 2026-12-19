import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toast } from 'sonner'
import { alreadyShown, FieldErrors } from '@/lib/api'

/**
 * What to do when a save fails: field messages from the server go under their fields (renamed
 * where the form's field has another name), a message for the whole form goes above the buttons,
 * a refusal for the person's role has already said so, and anything else becomes "Couldn't save the
 * deal. Try again."
 */
export function handleSaveError<T extends FieldValues>(
  error: unknown,
  {
    setError,
    setFormError,
    fields,
    noun,
    rename = {},
  }: {
    setError: UseFormSetError<T>
    setFormError: (message: string | null) => void
    fields: readonly string[]
    noun: string
    rename?: Record<string, string>
  },
) {
  if (error instanceof FieldErrors) {
    let placed = false
    for (const [key, message] of Object.entries(error.errors)) {
      const field = rename[key] ?? key
      if (fields.includes(field)) {
        setError(field as Path<T>, { type: 'server', message }, { shouldFocus: !placed })
        placed = true
      } else {
        setFormError(message)
      }
    }
    return
  }
  if (alreadyShown(error)) return
  toast.error(`Couldn't save the ${noun}. Try again.`)
}
