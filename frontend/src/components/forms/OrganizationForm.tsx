import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo, useState } from 'react'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useCreateOrganization, useOrganizations, useUpdateOrganization } from '@/lib/queries'
import type { Organization, OrganizationDetail, OrganizationListItem } from '@/lib/types'
import { emptyOrganization, organizationSchema, organizationToInput, type OrganizationValues } from '@/lib/validation'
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
const INDUSTRIES_ID = 'org-industries'

/**
 * The industries already in use, A to Z, each once (spec 2), so the field can suggest them and they
 * stay consistent. Spellings that differ only in case count as one, the most used spelling winning.
 */
export function industriesInUse(organizations: Pick<OrganizationListItem, 'industry'>[]): string[] {
  const spellings = new Map<string, Map<string, number>>()
  for (const { industry } of organizations) {
    const text = industry?.trim()
    if (!text) continue
    const key = text.toLowerCase()
    const counts = spellings.get(key) ?? new Map<string, number>()
    counts.set(text, (counts.get(text) ?? 0) + 1)
    spellings.set(key, counts)
  }
  const chosen = [...spellings.values()].map((counts) => [...counts].sort((a, b) => b[1] - a[1])[0][0])
  return chosen.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
}

export function OrganizationForm(props: Props) {
  return props.open ? <OrganizationFormDialog {...props} /> : null
}

/** An organization as the form holds it, with blanks where it has no website, industry or notes. */
function organizationValues(organization: Organization): OrganizationValues {
  return {
    name: organization.name,
    website: organization.website ?? '',
    industry: organization.industry ?? '',
    notes: organization.notes ?? '',
  }
}

function OrganizationFormDialog({ onOpenChange, organization, onSaved }: Props) {
  const editing = Boolean(organization)
  const [formError, setFormError] = useState<string | null>(null)
  const create = useCreateOrganization()
  const update = useUpdateOrganization()
  const form = useForm<OrganizationValues>({
    resolver: zodResolver(organizationSchema),
    defaultValues: organization ? organizationValues(organization) : emptyOrganization,
  })

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    const input = organizationToInput(values)
    const done = {
      onSuccess: (saved: OrganizationDetail) => {
        toast(editing ? 'Organization updated' : 'Organization added')
        onOpenChange(false)
        onSaved?.(saved)
      },
      onError: (error: unknown) =>
        handleSaveError(error, { setError: form.setError, setFormError, fields: FIELDS, noun: 'organization' }),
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
      initialFocus="org-name"
    >
      <OrganizationFields form={form} />
    </FormDialog>
  )
}

/** Name, Website, Industry and Notes (spec 5.8), each with its message. */
function OrganizationFields({ form }: { form: UseFormReturn<OrganizationValues> }) {
  const { register, formState } = form
  const errors = formState.errors
  const organizations = useOrganizations()
  const industries = useMemo(() => industriesInUse(organizations.data ?? []), [organizations.data])

  return (
    <>
      <Field label="Name" htmlFor="org-name" error={errors.name?.message}>
        <Input
          id="org-name"
          autoComplete="off"
          {...register('name')}
          {...errorProps('org-name', errors.name?.message)}
        />
      </Field>
      <Field label="Website" htmlFor="org-website" error={errors.website?.message}>
        <Input
          id="org-website"
          placeholder="example.com"
          autoComplete="off"
          {...register('website')}
          {...errorProps('org-website', errors.website?.message)}
        />
      </Field>
      <Field label="Industry" htmlFor="org-industry" error={errors.industry?.message}>
        {/* No autoComplete="off" here: some browsers turn off the list's suggestions with it. */}
        <Input
          id="org-industry"
          list={INDUSTRIES_ID}
          {...register('industry')}
          {...errorProps('org-industry', errors.industry?.message)}
        />
        <datalist id={INDUSTRIES_ID}>
          {industries.map((industry) => (
            <option key={industry} value={industry} />
          ))}
        </datalist>
      </Field>
      <Field label="Notes" htmlFor="org-notes" error={errors.notes?.message}>
        <Textarea id="org-notes" rows={4} {...register('notes')} {...errorProps('org-notes', errors.notes?.message)} />
      </Field>
    </>
  )
}
