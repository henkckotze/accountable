import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { errorProps, Field } from '@/components/forms/Field'
import { Logo } from '@/components/layout/Logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SIGN_IN_MESSAGES, signIn, type SignInProblem } from '@/lib/auth'
import { signInSchema, type SignInValues } from '@/lib/validation'

/** The screen every address shows until the person signs in (sign-in.md, The sign-in screen). */
export function SignInScreen({ notice }: { notice?: string }) {
  const [problem, setProblem] = useState<SignInProblem | null>(null)
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  })
  const { errors, isSubmitting } = form.formState

  const submit = form.handleSubmit(async ({ email, password }) => {
    setProblem(null)
    // On success the session changes and the gate shows the app in place of this screen.
    setProblem(await signIn(email, password))
  })

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-page px-6 py-10">
      <main className="w-[400px] rounded-panel bg-surface p-8">
        <div className="flex items-center gap-2.5 text-lg font-bold tracking-[-0.01em] text-ink">
          <Logo />
          Accountable
        </div>
        <h1 className="mt-7 text-2xl font-semibold tracking-[-0.01em] text-ink">Sign in</h1>
        {notice && (
          <p role="status" className="mt-2 text-sm text-ink">
            {notice}
          </p>
        )}
        <form method="post" noValidate onSubmit={submit} className="mt-6 grid gap-4">
          <Field label="Email" htmlFor="sign-in-email" error={errors.email?.message}>
            <Input
              id="sign-in-email"
              type="email"
              autoComplete="username"
              {...errorProps('sign-in-email', errors.email?.message)}
              {...form.register('email')}
            />
          </Field>
          <Field label="Password" htmlFor="sign-in-password" error={errors.password?.message}>
            <Input
              id="sign-in-password"
              type="password"
              autoComplete="current-password"
              {...errorProps('sign-in-password', errors.password?.message)}
              {...form.register('password')}
            />
          </Field>
          <Button type="submit" className="mt-2 h-10 w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in' : 'Sign in'}
          </Button>
          {problem && (
            <p role="alert" className="text-sm font-medium text-raspberry-ink">
              {SIGN_IN_MESSAGES[problem]}
            </p>
          )}
        </form>
      </main>
      <p className="text-sm text-muted-ink">
        To get an account, ask the person who looks after Accountable for your team.
      </p>
    </div>
  )
}
