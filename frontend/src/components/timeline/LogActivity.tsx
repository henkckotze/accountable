import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import {
  ACTIVITY_FIELDS,
  ACTIVITY_RENAME,
  ActivityFields,
  newActivityValues,
  nowTime,
  useActivityForm,
} from '@/components/forms/ActivityForm'
import { handleSaveError } from '@/components/forms/useFormSave'
import { Button } from '@/components/ui/button'
import { todayString } from '@/lib/dates'
import { useCreateActivity } from '@/lib/queries'
import { activityToInput } from '@/lib/validation'

/**
 * Log activity, at the top of a contact's or deal's timeline (spec 5.9). Happened is now unless the
 * user changes it: it follows the clock until then, and is read again when saving.
 */
export function LogActivity({ target }: { target: { contact_id: number } | { deal_id: number } }) {
  const create = useCreateActivity()
  const form = useActivityForm(newActivityValues())
  const [happenedChanged, setHappenedChanged] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (happenedChanged) return
    const timer = setInterval(() => {
      form.setValue('date', todayString())
      form.setValue('time', nowTime())
    }, 30_000)
    return () => clearInterval(timer)
  }, [happenedChanged, form])

  const save = form.handleSubmit((values) => {
    setFormError(null)
    create.mutate(
      { ...activityToInput(values, { happenedChanged }), ...target },
      {
        onSuccess: () => {
          toast('Activity logged')
          form.reset(newActivityValues())
          setHappenedChanged(false)
        },
        onError: (error) =>
          handleSaveError(error, {
            setError: form.setError,
            setFormError,
            fields: ACTIVITY_FIELDS,
            noun: 'activity',
            rename: ACTIVITY_RENAME,
          }),
      },
    )
  })

  function submit(event?: FormEvent<HTMLFormElement>) {
    if (!happenedChanged) {
      form.setValue('date', todayString())
      form.setValue('time', nowTime())
    }
    return save(event)
  }

  // In the description box, Enter starts a new line; Ctrl+Enter (or Cmd+Enter) saves.
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void submit()
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-label="Log activity" className="mb-4 rounded-card bg-page p-4">
      {/* Catches the Ctrl+Enter that bubbles up from the fields; the form keeps its own role and name. */}
      <div role="presentation" onKeyDown={keyDown} className="grid gap-3">
        <ActivityFields
          form={form}
          id="log"
          onHappenedChange={() => setHappenedChanged(true)}
          inline={
            <Button type="submit" disabled={create.isPending}>
              Log activity
            </Button>
          }
        />
        {formError && (
          <p role="alert" className="text-sm font-medium text-raspberry-ink">
            {formError}
          </p>
        )}
      </div>
    </form>
  )
}
