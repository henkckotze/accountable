import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { Controller, useForm, type UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Segmented } from '@/components/common/Segmented'
import { Input } from '@/components/ui/input'
import { STATUS_NAMES } from '@/lib/deals'
import { useCreateContact, useOrganizations, useUpdateContact } from '@/lib/queries'
import type { Contact, ContactDetail, ContactStatus } from '@/lib/types'
import { contactSchema, contactToInput, emptyContact, type ContactValues } from '@/lib/validation'
import { errorProps, Field } from './Field'
import { FormDialog } from './FormDialog'
import { RecordPicker, type PickerOption } from './RecordPicker'
import { handleSaveError } from './useFormSave'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this contact; adding a new one when left out. */
  contact?: Contact
  /** For a new contact: the status (the list's filter) and organization to start with. */
  defaults?: { status?: ContactStatus; organizationId?: number | null }
  onSaved?: (contact: ContactDetail) => void
}

const FIELDS = ['name', 'email', 'phone', 'job_title', 'organization_id', 'status'] as const
const STATUS_OPTIONS = (['lead', 'qualified', 'customer'] as const).map((value) => ({
  value,
  label: STATUS_NAMES[value],
}))

export function ContactForm(props: Props) {
  return props.open ? <ContactFormDialog {...props} /> : null
}

/** A contact as the form holds it, with blanks where it has no email, phone or job title. */
function contactValues(contact: Contact): ContactValues {
  return {
    name: contact.name,
    email: contact.email ?? '',
    phone: contact.phone ?? '',
    job_title: contact.job_title ?? '',
    organization_id: contact.organization_id,
    status: contact.status,
  }
}

function ContactFormDialog({ onOpenChange, contact, defaults, onSaved }: Props) {
  const editing = Boolean(contact)
  const [formError, setFormError] = useState<string | null>(null)
  const create = useCreateContact()
  const update = useUpdateContact()
  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: contact ? contactValues(contact) : emptyContact(defaults?.status, defaults?.organizationId),
  })

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    const input = contactToInput(values)
    const done = {
      onSuccess: (saved: ContactDetail) => {
        toast(editing ? 'Contact updated' : 'Contact added')
        onOpenChange(false)
        onSaved?.(saved)
      },
      onError: (error: unknown) =>
        handleSaveError(error, { setError: form.setError, setFormError, fields: FIELDS, noun: 'contact' }),
    }
    if (contact) update.mutate({ id: contact.id, input }, done)
    else create.mutate(input, done)
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={editing ? 'Edit contact' : 'New contact'}
      description={editing ? "Change the contact's details." : "Enter the new contact's details."}
      submitLabel={editing ? 'Save changes' : 'Add contact'}
      pending={create.isPending || update.isPending}
      formError={formError}
      onSubmit={submit}
      initialFocus="contact-name"
    >
      <ContactFields form={form} />
    </FormDialog>
  )
}

/** Name, Email, Phone, Job title, Organization and Status (spec 5.8), each with its message. */
function ContactFields({ form }: { form: UseFormReturn<ContactValues> }) {
  const { register, control, formState } = form
  const errors = formState.errors
  const organizations = useOrganizations()
  const organizationOptions = useMemo<PickerOption[]>(
    () => (organizations.data ?? []).map((o) => ({ id: o.id, name: o.name, hint: o.industry })),
    [organizations.data],
  )

  return (
    <>
      <Field label="Name" htmlFor="contact-name" error={errors.name?.message}>
        <Input
          id="contact-name"
          autoComplete="off"
          {...register('name')}
          {...errorProps('contact-name', errors.name?.message)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Email" htmlFor="contact-email" error={errors.email?.message}>
          <Input
            id="contact-email"
            type="email"
            autoComplete="off"
            {...register('email')}
            {...errorProps('contact-email', errors.email?.message)}
          />
        </Field>
        <Field label="Phone" htmlFor="contact-phone" error={errors.phone?.message}>
          <Input
            id="contact-phone"
            type="tel"
            autoComplete="off"
            {...register('phone')}
            {...errorProps('contact-phone', errors.phone?.message)}
          />
        </Field>
      </div>
      <Field label="Job title" htmlFor="contact-job" error={errors.job_title?.message}>
        <Input
          id="contact-job"
          autoComplete="off"
          {...register('job_title')}
          {...errorProps('contact-job', errors.job_title?.message)}
        />
      </Field>
      <Field label="Organization" htmlFor="contact-org" error={errors.organization_id?.message}>
        <Controller
          control={control}
          name="organization_id"
          render={({ field }) => (
            <RecordPicker
              id="contact-org"
              options={organizationOptions}
              value={field.value}
              onChange={(id) => field.onChange(id)}
              placeholder="No organization"
              searchPlaceholder="Search organizations"
              optional
              invalid={Boolean(errors.organization_id)}
            />
          )}
        />
      </Field>
      <Field label="Status" htmlFor="contact-status" error={errors.status?.message}>
        <Controller
          control={control}
          name="status"
          render={({ field }) => (
            <Segmented
              id="contact-status"
              label="Status"
              value={field.value}
              onChange={field.onChange}
              options={STATUS_OPTIONS}
            />
          )}
        />
      </Field>
    </>
  )
}
