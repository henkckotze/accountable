// The four forms' fields and checks, with the messages in spec 5.8. The backend checks the same
// rules and answers with the same messages, so a server error lands under the same field.
// Form values are what the inputs hold (mostly strings); toInput() turns them into what the API takes.

import { z } from 'zod'
import { parseDate } from './dates'
import type {
  ActivityInput,
  ActivityType,
  ContactInput,
  ContactStatus,
  DealInput,
  OrganizationInput,
  Stage,
} from './types'

export const MAX_NAME = 200
export const MAX_TEXT = 5000
export const MAX_VALUE = 999_999_999
/** The time an activity happened may be up to a minute ahead, for small clock differences. */
export const FUTURE_ALLOWANCE_MS = 60_000

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/

const tooLong = (limit: number) => `Use ${limit.toLocaleString('en-US')} characters or fewer`
const shortText = z.string().refine((v) => v.trim().length <= MAX_NAME, tooLong(MAX_NAME))
const name = z
  .string()
  .refine((v) => v.trim().length > 0, 'Enter a name')
  .refine((v) => v.trim().length <= MAX_NAME, tooLong(MAX_NAME))
const longText = z.string().refine((v) => v.trim().length <= MAX_TEXT, tooLong(MAX_TEXT))

function blankToNull(value: string): string | null {
  const text = value.trim()
  return text === '' ? null : text
}

/** "12,500" or "$12500" as a number; NaN if it isn't one. */
export function parseAmount(value: string): number {
  const text = value.replace(/[$,\s]/g, '')
  if (text === '' || !/^-?\d*\.?\d*$/.test(text)) return Number.NaN
  return Number(text)
}

// ---------- Organization ----------

export const organizationSchema = z.object({
  name,
  website: z.string().refine((v) => v.trim().length <= 2000, tooLong(2000)),
  industry: shortText,
  notes: longText,
})
export type OrganizationValues = z.infer<typeof organizationSchema>

export const emptyOrganization: OrganizationValues = { name: '', website: '', industry: '', notes: '' }

export function organizationToInput(values: OrganizationValues): OrganizationInput {
  return {
    name: values.name.trim(),
    website: blankToNull(values.website),
    industry: blankToNull(values.industry),
    notes: blankToNull(values.notes),
  }
}

// ---------- Contact ----------

export const contactSchema = z.object({
  name,
  email: z
    .string()
    .refine((v) => v.trim() === '' || (v.trim().length <= 320 && EMAIL.test(v.trim())), 'Enter a valid email address'),
  phone: shortText,
  job_title: shortText,
  organization_id: z.number().nullable(),
  status: z.enum(['lead', 'qualified', 'customer'], 'Choose a status'),
})
export type ContactValues = z.infer<typeof contactSchema>

export function emptyContact(status: ContactStatus = 'lead', organizationId: number | null = null): ContactValues {
  return { name: '', email: '', phone: '', job_title: '', organization_id: organizationId, status }
}

export function contactToInput(values: ContactValues): ContactInput {
  return {
    name: values.name.trim(),
    email: blankToNull(values.email),
    phone: blankToNull(values.phone),
    job_title: blankToNull(values.job_title),
    organization_id: values.organization_id,
    status: values.status,
  }
}

// ---------- Deal ----------

export const dealSchema = z.object({
  name,
  main_contact_id: z
    .number('Choose a main contact')
    .nullable()
    .refine((v) => v != null && v > 0, 'Choose a main contact'),
  organization_id: z.number().nullable(),
  stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'], 'Choose a stage'),
  value: z.string().superRefine((v, ctx) => {
    const amount = parseAmount(v)
    let message: string | null = null
    if (Number.isNaN(amount) || amount < 0) message = 'Enter a value of $0 or more'
    else if (amount > MAX_VALUE) message = 'Enter a value of $999,999,999 or less'
    else if (!Number.isInteger(amount)) message = 'Enter a value in whole dollars'
    if (message) ctx.addIssue({ code: 'custom', message })
  }),
  probability: z.string().refine((v) => {
    const p = parseAmount(v.replace('%', ''))
    return Number.isInteger(p) && p >= 0 && p <= 100
  }, 'Enter a probability from 0% to 100%'),
  close_date: z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), 'Choose a close date'),
})
export type DealValues = z.infer<typeof dealSchema>

export function dealToInput(values: DealValues): DealInput {
  return {
    name: values.name.trim(),
    main_contact_id: values.main_contact_id as number,
    organization_id: values.organization_id,
    stage: values.stage as Stage,
    value: parseAmount(values.value),
    probability: parseAmount(values.probability.replace('%', '')),
    close_date: values.close_date,
  }
}

// ---------- Activity ----------

/** The moment a date ('YYYY-MM-DD') and a time ('14:30') stand for, on this computer. */
export function combineDateTime(date: string, time: string): Date | null {
  const match = TIME.exec(time.trim())
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const when = parseDate(date)
  when.setHours(Number(match[1]), Number(match[2]), 0, 0)
  return when
}

export const activitySchema = z
  .object({
    type: z.enum(['note', 'call', 'email'], 'Choose a type'),
    description: z
      .string()
      .refine((v) => v.trim().length > 0, 'Enter a description')
      .refine((v) => v.trim().length <= MAX_TEXT, tooLong(MAX_TEXT)),
    date: z.string(),
    time: z.string(),
    follow_up_date: z.string().nullable(),
    follow_up_done: z.boolean(),
  })
  .superRefine((values, ctx) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date)) {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'Enter when it happened' })
      return
    }
    if (!TIME.test(values.time.trim())) {
      ctx.addIssue({ code: 'custom', path: ['time'], message: 'Enter a time such as 14:30' })
      return
    }
    const when = combineDateTime(values.date, values.time)
    if (when && when.getTime() > Date.now() + FUTURE_ALLOWANCE_MS) {
      ctx.addIssue({ code: 'custom', path: ['time'], message: "The time can't be in the future" })
    }
  })
export type ActivityValues = z.infer<typeof activitySchema>

/**
 * What the API takes. Happened is sent only when the user changed it: the fields hold minutes, so
 * sending them unchanged would cut the seconds off. Left out, a new activity is timed by the server
 * at the moment it's saved, so it's newer than a stage change made a few seconds before, and an
 * edited activity keeps its time.
 */
export function activityToInput(
  values: ActivityValues,
  { happenedChanged }: { happenedChanged: boolean },
): ActivityInput {
  const input: ActivityInput = {
    type: values.type as ActivityType,
    description: values.description.trim(),
    follow_up_date: values.follow_up_date || null,
    follow_up_done: values.follow_up_date ? values.follow_up_done : false,
  }
  if (happenedChanged) input.occurred_at = (combineDateTime(values.date, values.time) as Date).toISOString()
  return input
}

// ---------- Signing in ----------

export const signInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address')
    .refine((v) => v.length <= 320 && EMAIL.test(v), 'Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})

export type SignInValues = z.infer<typeof signInSchema>

// ---------- Your name ----------

export const yourNameSchema = z.object({
  name: z
    .string()
    .refine((v) => v.trim().length > 0, 'Enter your name')
    .refine((v) => v.trim().length <= MAX_NAME, tooLong(MAX_NAME)),
})

export type YourNameValues = z.infer<typeof yourNameSchema>

// ---------- Adding a user ----------

/** The "New user" dialog (RBAC.md, Adding a user). Whether they're already a user is the server's to say. */
export const newUserSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter an email address')
    .refine((v) => v.length <= 320 && EMAIL.test(v), 'Enter a valid email address'),
  role: z.enum(['admin', 'read_write', 'read_only'], 'Choose a role'),
})

export type NewUserValues = z.infer<typeof newUserSchema>
