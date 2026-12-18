import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { errorProps, Field } from '@/components/forms/Field'
import { FormDialog } from '@/components/forms/FormDialog'
import { handleSaveError } from '@/components/forms/useFormSave'
import { Input } from '@/components/ui/input'
import { useSetName } from '@/lib/me'
import { yourNameSchema, type YourNameValues } from '@/lib/validation'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Your name as it is, or null until you set one. */
  name: string | null
}

const FIELDS = ['name'] as const

/** "Your name", with one field, opened from your menu (common.md, Your menu). */
export function NameDialog(props: Props) {
  return props.open ? <NameDialogForm {...props} /> : null
}

function NameDialogForm({ onOpenChange, name }: Props) {
  const [formError, setFormError] = useState<string | null>(null)
  const setName = useSetName()
  const form = useForm<YourNameValues>({ resolver: zodResolver(yourNameSchema), defaultValues: { name: name ?? '' } })
  const error = form.formState.errors.name?.message

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    setName.mutate(values.name.trim(), {
      onSuccess: () => {
        toast('Name saved')
        onOpenChange(false)
      },
      onError: (problem: unknown) =>
        handleSaveError(problem, { setError: form.setError, setFormError, fields: FIELDS, noun: 'name' }),
    })
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title="Your name"
      description="Your name shows on the records and activities you add."
      submitLabel="Save name"
      pending={setName.isPending}
      formError={formError}
      onSubmit={submit}
      initialFocus="your-name"
      className="sm:max-w-[440px]"
    >
      <Field label="Name" htmlFor="your-name" error={error}>
        <Input id="your-name" autoComplete="name" {...form.register('name')} {...errorProps('your-name', error)} />
      </Field>
    </FormDialog>
  )
}
