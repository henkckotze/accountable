import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCreateOrganization, useUpdateOrganization } from '@/lib/queries'
import type { Organization, OrganizationDetail } from '@/lib/types'
import {
  emptyOrganization,
  organizationSchema,
  organizationToInput,
  type OrganizationValues,
} from '@/lib/validation'
import { errorProps, Field } from './Field'
import { FormDialog } from './FormDialog'
import { handleSaveError } from './useFormSave'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editing this organization; adding a new one when left out. */
  organization?: Organization
  onSaved?: (organization: OrganizationDetail) => void
}

const FIELDS = ['name', 'website', 'industry', 'notes'] as const

export function OrganizationForm(props: Props) {
  return props.open ? <OrganizationFormDialog {...props} /> : null
}

function OrganizationFormDialog({ onOpenChange, organization, onSaved }: Props) {
  const editing = Boolean(organization)
  const [formError, setFormError] = useState<string | null>(null)
  const create = useCreateOrganization()
  const update = useUpdateOrganization()
  const { register, handleSubmit, setError, formState } = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: organization
      ? {
          name: organization.name,
          website: organization.website ?? '',
          industry: organization.industry ?? '',
          notes: organization.notes ?? '',
        }
      : emptyOrganization,
  })
  const errors = formState.errors

  const submit = handleSubmit((values) => {
    setFormError(null)
    const input = organizationToInput(values)
    const done = {
      onSuccess: (saved: OrganizationDetail) => {
        toast(editing ? 'Organization updated' : 'Organization added')
        onOpenChange(false)
        onSaved?.(saved)
      },
      onError: (error: unknown) => handleSaveError(error, { setError, setFormError, fields: FIELDS, noun: 'organization' }),
    }
    if (organization) update.mutate({ id: organization.id, input }, done)
    else create.mutate(input, done)
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={editing ? 'Edit organization' : 'New organization'}
      description={editing ? "Change the organization's details." : "Enter the new organization's details."}
      submitLabel={editing ? 'Save changes' : 'Add organization'}
      pending={create.isPending || update.isPending}
      formError={formError}
      onSubmit={submit}
    >
      <Field label="Name" htmlFor="org-name" error={errors.name?.message}>
        <Input id="org-name" autoFocus autoComplete="off" {...register('name')} {...errorProps('org-name', errors.name?.message)} />
      </Field>
      <Field label="Website" htmlFor="org-website" error={errors.website?.message}>
        <Input id="org-website" placeholder="example.com" autoComplete="off" {...register('website')} {...errorProps('org-website', errors.website?.message)} />
      </Field>
      <Field label="Industry" htmlFor="org-industry" error={errors.industry?.message}>
        <Input id="org-industry" autoComplete="off" {...register('industry')} {...errorProps('org-industry', errors.industry?.message)} />
      </Field>
      <Field label="Notes" htmlFor="org-notes" error={errors.notes?.message}>
        <Textarea id="org-notes" rows={4} {...register('notes')} {...errorProps('org-notes', errors.notes?.message)} />
      </Field>
    </FormDialog>
  )
}
