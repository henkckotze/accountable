import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { Controller, useForm, type UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Segmented } from '@/components/common/Segmented'
import { Input } from '@/components/ui/input'
import { addDays, todayString } from '@/lib/dates'
import { isClosed, STAGE_COLORS, STAGE_NAMES, STAGES, USUAL_PROBABILITY } from '@/lib/deals'
import { useContacts, useCreateDeal, useOrganizations, useUpdateDeal } from '@/lib/queries'
import type { Deal, Stage } from '@/lib/types'
import { dealSchema, dealToInput, type DealValues } from '@/lib/validation'
import { MoneyInput, PercentInput } from './AmountInputs'
import { DateField } from './DateField'
import { errorProps, Field } from './Field'
import { FormDialog } from './FormDialog'
import { RecordPicker, type PickerOption } from './RecordPicker'
import { handleSaveError } from './useFormSave'

export type DealDefaults = { stage?: Stage; organizationId?: number | null; mainContactId?: number | null }

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this deal; adding a new one when left out. */
  deal?: Deal
  /** For a new deal: the stage (from a board column), organization and main contact to start with. */
  defaults?: DealDefaults
  onSaved?: (deal: Deal) => void
}

const FIELDS = ['name', 'main_contact_id', 'organization_id', 'stage', 'value', 'probability', 'close_date'] as const
const STAGE_OPTIONS = STAGES.map((stage) => ({
  value: stage,
  label: (
    <>
      <span aria-hidden className="size-2 rounded-full" style={{ background: STAGE_COLORS[stage].solid }} />
      {STAGE_NAMES[stage]}
    </>
  ),
  ariaLabel: STAGE_NAMES[stage],
}))

/** The values a new deal starts with: the usual probability, and a close date 30 days ahead. */
export function newDealValues(defaults: DealDefaults = {}, today = todayString()): DealValues {
  const stage = defaults.stage ?? 'new'
  return {
    name: '',
    main_contact_id: defaults.mainContactId ?? null,
    organization_id: defaults.organizationId ?? null,
    stage,
    value: '',
    probability: String(USUAL_PROBABILITY[stage]),
    close_date: isClosed(stage) ? today : addDays(today, 30),
  }
}

export function DealForm(props: Props) {
  return props.open ? <DealFormDialog {...props} /> : null
}

/** A deal as the form holds it: the amounts as the text in their fields. */
function dealValues(deal: Deal): DealValues {
  return {
    name: deal.name,
    main_contact_id: deal.main_contact_id,
    organization_id: deal.organization_id,
    stage: deal.stage,
    value: String(deal.value),
    probability: String(deal.probability),
    close_date: deal.close_date,
  }
}

function DealFormDialog({ onOpenChange, deal, defaults, onSaved }: Props) {
  const editing = Boolean(deal)
  const [formError, setFormError] = useState<string | null>(null)
  const create = useCreateDeal()
  const update = useUpdateDeal()
  const form = useForm<DealValues>({
    resolver: zodResolver(dealSchema),
    defaultValues: deal ? dealValues(deal) : newDealValues(defaults),
  })

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    const input = dealToInput(values)
    const done = {
      onSuccess: (saved: Deal) => {
        toast(editing ? 'Deal updated' : 'Deal added')
        onOpenChange(false)
        onSaved?.(saved)
      },
      onError: (error: unknown) =>
        handleSaveError(error, { setError: form.setError, setFormError, fields: FIELDS, noun: 'deal' }),
    }
    if (deal) update.mutate({ id: deal.id, input }, done)
    else create.mutate(input, done)
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={editing ? 'Edit deal' : 'New deal'}
      description={editing ? "Change the deal's details." : "Enter the new deal's details."}
      submitLabel={editing ? 'Save changes' : 'Add deal'}
      pending={create.isPending || update.isPending}
      formError={formError}
      onSubmit={submit}
      initialFocus="deal-name"
      className="sm:max-w-[600px]"
    >
      <DealFields form={form} />
    </FormDialog>
  )
}

/**
 * Name, Main contact, Organization, Stage, Value, Probability and Close date (spec 5.8), each with
 * its message. A new stage fills in its usual probability and a main contact fills in their organization.
 */
function DealFields({ form }: { form: UseFormReturn<DealValues> }) {
  const { register, control, formState, getValues, setValue } = form
  const errors = formState.errors
  const contacts = useContacts()
  const organizations = useOrganizations()

  const contactOptions = useMemo<PickerOption[]>(
    () => (contacts.data ?? []).map((c) => ({ id: c.id, name: c.name, hint: c.organization?.name })),
    [contacts.data],
  )
  const organizationOf = useMemo(
    () => new Map((contacts.data ?? []).map((c) => [c.id, c.organization_id])),
    [contacts.data],
  )
  const organizationOptions = useMemo<PickerOption[]>(
    () => (organizations.data ?? []).map((o) => ({ id: o.id, name: o.name, hint: o.industry })),
    [organizations.data],
  )

  /** A new stage fills in its usual probability, and Won or Lost fills in today's close date. */
  function changeStage(stage: Stage) {
    setValue('stage', stage, { shouldDirty: true })
    setValue('probability', String(USUAL_PROBABILITY[stage]), {
      shouldDirty: true,
      shouldValidate: formState.isSubmitted,
    })
    if (isClosed(stage)) setValue('close_date', todayString(), { shouldDirty: true })
  }

  /** Picking a main contact fills an empty organization with theirs, and leaves a chosen one alone. */
  function changeMainContact(id: number | null) {
    setValue('main_contact_id', id, { shouldDirty: true, shouldValidate: formState.isSubmitted })
    if (id !== null && getValues('organization_id') === null) {
      const organizationId = organizationOf.get(id) ?? null
      if (organizationId !== null) setValue('organization_id', organizationId, { shouldDirty: true })
    }
  }

  return (
    <>
      <Field label="Name" htmlFor="deal-name" error={errors.name?.message}>
        <Input
          id="deal-name"
          autoComplete="off"
          {...register('name')}
          {...errorProps('deal-name', errors.name?.message)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Main contact" htmlFor="deal-contact" error={errors.main_contact_id?.message}>
          <Controller
            control={control}
            name="main_contact_id"
            render={({ field }) => (
              <RecordPicker
                id="deal-contact"
                options={contactOptions}
                value={field.value}
                onChange={changeMainContact}
                placeholder="Choose a contact"
                searchPlaceholder="Search contacts"
                invalid={Boolean(errors.main_contact_id)}
                describedBy={errors.main_contact_id ? 'deal-contact-error' : undefined}
              />
            )}
          />
        </Field>
        <Field label="Organization" htmlFor="deal-org" error={errors.organization_id?.message}>
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <RecordPicker
                id="deal-org"
                options={organizationOptions}
                value={field.value}
                onChange={(id) => field.onChange(id)}
                placeholder="No organization"
                searchPlaceholder="Search organizations"
                optional
              />
            )}
          />
        </Field>
      </div>
      <Field label="Stage" htmlFor="deal-stage" error={errors.stage?.message}>
        <Controller
          control={control}
          name="stage"
          render={({ field }) => (
            <Segmented
              id="deal-stage"
              label="Stage"
              value={field.value}
              onChange={changeStage}
              options={STAGE_OPTIONS}
              itemClassName="px-2.5"
            />
          )}
        />
      </Field>
      <div className="grid grid-cols-[1fr_120px_1fr] gap-4">
        <Field label="Value" htmlFor="deal-value" error={errors.value?.message}>
          <MoneyInput id="deal-value" {...register('value')} {...errorProps('deal-value', errors.value?.message)} />
        </Field>
        <Field label="Probability" htmlFor="deal-probability" error={errors.probability?.message}>
          <PercentInput
            id="deal-probability"
            {...register('probability')}
            {...errorProps('deal-probability', errors.probability?.message)}
          />
        </Field>
        <Field label="Close date" htmlFor="deal-close" error={errors.close_date?.message}>
          <Controller
            control={control}
            name="close_date"
            render={({ field }) => (
              <DateField
                id="deal-close"
                value={field.value}
                onChange={field.onChange}
                invalid={Boolean(errors.close_date)}
                describedBy={errors.close_date ? 'deal-close-error' : undefined}
              />
            )}
          />
        </Field>
      </div>
    </>
  )
}
