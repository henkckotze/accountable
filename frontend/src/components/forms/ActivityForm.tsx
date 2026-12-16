import { zodResolver } from '@hookform/resolvers/zod'
import { format } from 'date-fns'
import { useState } from 'react'
import { Controller, useForm, type UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { ActivityIcon } from '@/components/common/ActivityIcon'
import { Segmented } from '@/components/common/Segmented'
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import { ACTIVITY_NAMES, ACTIVITY_TYPES } from '@/lib/activities'
import { toDateString, todayString } from '@/lib/dates'
import { useCreateActivity, useUpdateActivity } from '@/lib/queries'
import type { Activity, ActivityType } from '@/lib/types'
import { activitySchema, activityToInput, type ActivityValues } from '@/lib/validation'
import { DateField } from './DateField'
import { DateTimeField } from './DateTimeField'
import { errorProps, Field } from './Field'
import { FormDialog } from './FormDialog'
import { handleSaveError } from './useFormSave'

export const ACTIVITY_FIELDS = ['type', 'description', 'date', 'time', 'follow_up_date', 'follow_up_done'] as const
/** The API's names for the form's fields, where they differ. */
export const ACTIVITY_RENAME = { occurred_at: 'time' }

const TYPE_OPTIONS = ACTIVITY_TYPES.map((type) => ({
  value: type,
  label: (
    <>
      <ActivityIcon type={type} className="size-3.5" />
      {ACTIVITY_NAMES[type]}
    </>
  ),
  ariaLabel: ACTIVITY_NAMES[type],
}))

/** The time now, as the Happened field shows it ("14:30"). */
export function nowTime(): string {
  return format(new Date(), 'HH:mm')
}

/** A new activity: a note, happening now, with no follow-up. */
export function newActivityValues(): ActivityValues {
  return {
    type: 'note',
    description: '',
    date: todayString(),
    time: nowTime(),
    follow_up_date: null,
    follow_up_done: false,
  }
}

export function activityValues(activity: Activity): ActivityValues {
  const when = new Date(activity.occurred_at)
  return {
    type: activity.type,
    description: activity.description,
    date: toDateString(when),
    time: format(when, 'HH:mm'),
    follow_up_date: activity.follow_up_date,
    follow_up_done: activity.follow_up_done,
  }
}

type FieldsProps = {
  form: UseFormReturn<ActivityValues>
  /** Makes the fields' ids unique on the page. */
  id: string
  /** Editing shows Done for a follow-up. */
  editing?: boolean
  /** Called when the user changes Happened, so "now" stops following the clock. */
  onHappenedChange?: () => void
  /** Laid out for the timeline's narrow column, with the button beside the follow-up date. */
  inline?: React.ReactNode
}

/** Type, Description, Happened and Follow-up date (spec 5.8), shared by Log activity and the edit form. */
export function ActivityFields({ form, id, editing, onHappenedChange, inline }: FieldsProps) {
  const { control, register, formState, setValue, watch } = form
  const errors = formState.errors
  const followUp = watch('follow_up_date')
  const type = watch('type') as ActivityType
  const timeError = errors.date?.message ?? errors.time?.message

  return (
    <>
      <Field label="Type" htmlFor={`${id}-type`} error={errors.type?.message} hideLabel={Boolean(inline)}>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Segmented
              id={`${id}-type`}
              label="Type"
              value={field.value as ActivityType}
              onChange={field.onChange}
              options={TYPE_OPTIONS}
            />
          )}
        />
      </Field>
      <Field
        label="Description"
        htmlFor={`${id}-description`}
        error={errors.description?.message}
        hideLabel={Boolean(inline)}
      >
        <Textarea
          id={`${id}-description`}
          rows={3}
          placeholder={
            type === 'call' ? 'What was said' : type === 'email' ? 'What the email was about' : 'What to remember'
          }
          className="min-h-[76px] resize-y"
          {...register('description')}
          {...errorProps(`${id}-description`, errors.description?.message)}
        />
      </Field>
      <Field label="Happened" htmlFor={`${id}-happened`} error={timeError}>
        <DateTimeField
          id={`${id}-happened`}
          date={watch('date')}
          time={watch('time')}
          onDateChange={(value) => {
            setValue('date', value, { shouldDirty: true, shouldValidate: formState.isSubmitted })
            onHappenedChange?.()
          }}
          onTimeChange={(value) => {
            setValue('time', value, { shouldDirty: true, shouldValidate: formState.isSubmitted })
            onHappenedChange?.()
          }}
          dateInvalid={Boolean(errors.date)}
          timeInvalid={Boolean(errors.time)}
          describedBy={timeError ? `${id}-happened-error` : undefined}
        />
      </Field>
      <div className={inline ? 'grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3' : 'grid gap-4'}>
        <Field label="Follow up on" htmlFor={`${id}-follow-up`} error={errors.follow_up_date?.message}>
          <DateField
            id={`${id}-follow-up`}
            value={followUp ?? ''}
            placeholder="No follow-up"
            clearable
            onChange={(value) => {
              setValue('follow_up_date', value || null, { shouldDirty: true })
              // Removing the follow-up date clears Done (spec 2, Activity).
              if (!value) setValue('follow_up_done', false, { shouldDirty: true })
            }}
          />
        </Field>
        {inline}
      </div>
      {editing && followUp && (
        <Controller
          control={control}
          name="follow_up_done"
          render={({ field }) => (
            <label htmlFor={`${id}-done`} className="flex w-fit cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                id={`${id}-done`}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              Follow-up done
            </label>
          )}
        />
      )}
    </>
  )
}

export function useActivityForm(defaultValues: ActivityValues) {
  return useForm<ActivityValues>({ resolver: zodResolver(activitySchema), defaultValues })
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this activity; logging a new one on `target` when left out. */
  activity?: Activity
  target?: { contact_id?: number; deal_id?: number }
}

export function ActivityForm(props: Props) {
  return props.open ? <ActivityFormDialog {...props} /> : null
}

function ActivityFormDialog({ onOpenChange, activity, target }: Props) {
  const editing = Boolean(activity)
  const [formError, setFormError] = useState<string | null>(null)
  const create = useCreateActivity()
  const update = useUpdateActivity()
  const [initial] = useState(() => (activity ? activityValues(activity) : newActivityValues()))
  const form = useActivityForm(initial)

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    const happenedChanged = values.date !== initial.date || values.time !== initial.time
    const input = activityToInput(values, { happenedChanged })
    const done = {
      onSuccess: () => {
        toast(editing ? 'Activity updated' : 'Activity logged')
        onOpenChange(false)
      },
      onError: (error: unknown) =>
        handleSaveError(error, {
          setError: form.setError,
          setFormError,
          fields: ACTIVITY_FIELDS,
          noun: 'activity',
          rename: ACTIVITY_RENAME,
        }),
    }
    if (activity) update.mutate({ id: activity.id, input }, done)
    else create.mutate({ ...input, ...target }, done)
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={editing ? 'Edit activity' : 'Log activity'}
      description={editing ? "Change the activity's details." : 'Enter what happened.'}
      submitLabel={editing ? 'Save changes' : 'Log activity'}
      pending={create.isPending || update.isPending}
      formError={formError}
      onSubmit={submit}
      initialFocus="activity-description"
    >
      <ActivityFields form={form} id="activity" editing={editing} />
    </FormDialog>
  )
}
