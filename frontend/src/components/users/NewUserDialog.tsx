import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Segmented } from '@/components/common/Segmented'
import { errorProps, Field } from '@/components/forms/Field'
import { FormDialog } from '@/components/forms/FormDialog'
import { handleSaveError } from '@/components/forms/useFormSave'
import { Input } from '@/components/ui/input'
import { ROLE_NAMES, ROLES } from '@/lib/roles'
import type { Role } from '@/lib/types'
import { useAddUser } from '@/lib/users'
import { newUserSchema, type NewUserValues } from '@/lib/validation'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const FIELDS = ['email', 'role'] as const
const ROLE_OPTIONS = ROLES.map((role) => ({ value: role, label: ROLE_NAMES[role] }))

/** "New user": an email address and a role, starting at Read only (RBAC.md, Adding a user). */
export function NewUserDialog(props: Props) {
  // Mounted only while open, so it starts empty each time.
  return props.open ? <NewUserForm {...props} /> : null
}

function NewUserForm({ onOpenChange }: Props) {
  const [formError, setFormError] = useState<string | null>(null)
  const add = useAddUser()
  const form = useForm<NewUserValues>({
    resolver: zodResolver(newUserSchema),
    defaultValues: { email: '', role: 'read_only' },
  })
  const errors = form.formState.errors

  const submit = form.handleSubmit((values) => {
    setFormError(null)
    add.mutate(values, {
      onSuccess: () => {
        toast('User added')
        onOpenChange(false)
      },
      onError: (problem: unknown) =>
        handleSaveError(problem, { setError: form.setError, setFormError, fields: FIELDS, noun: 'user' }),
    })
  })

  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title="New user"
      description="Add a person by email address, and choose their role."
      submitLabel="Add user"
      pending={add.isPending}
      formError={formError}
      onSubmit={submit}
      initialFocus="new-user-email"
      className="sm:max-w-[480px]"
    >
      <Field label="Email" htmlFor="new-user-email" error={errors.email?.message}>
        <Input
          id="new-user-email"
          type="email"
          autoComplete="off"
          {...form.register('email')}
          {...errorProps('new-user-email', errors.email?.message)}
        />
      </Field>
      <Field label="Role" htmlFor="new-user-role" error={errors.role?.message}>
        <Controller
          control={form.control}
          name="role"
          render={({ field }) => (
            <Segmented
              id="new-user-role"
              label="Role"
              value={field.value as Role}
              onChange={field.onChange}
              options={ROLE_OPTIONS}
            />
          )}
        />
      </Field>
      <p className="text-sm text-muted-ink">
        Make their account in Supabase&apos;s dashboard too, with the same email address. They&apos;ll get this role the
        first time they sign in.
      </p>
    </FormDialog>
  )
}
