import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { z } from 'zod'
import {
  activitySchema,
  activityToInput,
  combineDateTime,
  contactSchema,
  contactToInput,
  dealSchema,
  dealToInput,
  emptyContact,
  emptyOrganization,
  organizationSchema,
  organizationToInput,
  parseAmount,
  type ActivityValues,
  type DealValues,
} from './validation'

/** The message for each field that fails, as the form shows them. */
function messages(schema: z.ZodType, values: unknown): Record<string, string> {
  const result = schema.safeParse(values)
  if (result.success) return {}
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]))
}

const long = (length: number) => 'x'.repeat(length)

describe('parseAmount', () => {
  it('reads amounts typed with a $ sign, commas or spaces', () => {
    expect(parseAmount('12,500')).toBe(12_500)
    expect(parseAmount('$12500')).toBe(12_500)
    expect(parseAmount(' $ 1 250 ')).toBe(1250)
    expect(parseAmount('99.5')).toBe(99.5)
    expect(parseAmount('-5')).toBe(-5)
  })

  it('is not a number for blank or other text', () => {
    expect(parseAmount('')).toBeNaN()
    expect(parseAmount('$')).toBeNaN()
    expect(parseAmount('twelve')).toBeNaN()
    expect(parseAmount('1.2.3')).toBeNaN()
  })
})

describe('organization form', () => {
  it('needs a name, and nothing else', () => {
    expect(messages(organizationSchema, emptyOrganization)).toEqual({ name: 'Enter a name' })
    expect(messages(organizationSchema, { ...emptyOrganization, name: '   ' })).toEqual({ name: 'Enter a name' })
    expect(messages(organizationSchema, { ...emptyOrganization, name: 'Acme' })).toEqual({})
  })

  it('refuses text longer than each field takes', () => {
    expect(
      messages(organizationSchema, {
        name: long(201),
        website: long(2001),
        industry: long(201),
        notes: long(5001),
      }),
    ).toEqual({
      name: 'Use 200 characters or fewer',
      website: 'Use 2,000 characters or fewer',
      industry: 'Use 200 characters or fewer',
      notes: 'Use 5,000 characters or fewer',
    })
  })

  it('sends trimmed text, and blank fields as empty', () => {
    expect(organizationToInput({ name: ' Acme ', website: ' acme.com ', industry: '  ', notes: '' })).toEqual({
      name: 'Acme',
      website: 'acme.com',
      industry: null,
      notes: null,
    })
  })
})

describe('contact form', () => {
  it('starts as a lead with no organization, or as the status and organization given', () => {
    expect(emptyContact()).toEqual({
      name: '',
      email: '',
      phone: '',
      job_title: '',
      organization_id: null,
      status: 'lead',
    })
    expect(emptyContact('customer', 4)).toMatchObject({ status: 'customer', organization_id: 4 })
  })

  it('takes a blank email, but not one that is not an email address', () => {
    const contact = { ...emptyContact(), name: 'Sarah Chen' }
    expect(messages(contactSchema, contact)).toEqual({})
    expect(messages(contactSchema, { ...contact, email: ' sarah@brightline.com ' })).toEqual({})
    expect(messages(contactSchema, { ...contact, email: 'sarah@brightline' })).toEqual({
      email: 'Enter a valid email address',
    })
    expect(messages(contactSchema, { ...contact, email: `${long(320)}@brightline.com` })).toEqual({
      email: 'Enter a valid email address',
    })
  })

  it('needs a name and a status', () => {
    expect(messages(contactSchema, { ...emptyContact(), status: 'partner' })).toEqual({
      name: 'Enter a name',
      status: 'Choose a status',
    })
  })

  it('sends trimmed text, and blank fields as empty', () => {
    expect(
      contactToInput({
        name: ' Sarah Chen ',
        email: '',
        phone: ' 555-0100 ',
        job_title: ' ',
        organization_id: 4,
        status: 'qualified',
      }),
    ).toEqual({
      name: 'Sarah Chen',
      email: null,
      phone: '555-0100',
      job_title: null,
      organization_id: 4,
      status: 'qualified',
    })
  })
})

describe('deal form', () => {
  const deal: DealValues = {
    name: 'Brightline renewal',
    main_contact_id: 3,
    organization_id: null,
    stage: 'proposal',
    value: '$12,500',
    probability: '50%',
    close_date: '2027-01-31',
  }

  it('takes a complete deal', () => {
    expect(messages(dealSchema, deal)).toEqual({})
  })

  it('needs a name, a main contact, a stage and a close date', () => {
    expect(messages(dealSchema, { ...deal, name: '', main_contact_id: null, stage: 'maybe', close_date: '' })).toEqual({
      name: 'Enter a name',
      main_contact_id: 'Choose a main contact',
      stage: 'Choose a stage',
      close_date: 'Choose a close date',
    })
  })

  it('takes a value in whole dollars from $0 to $999,999,999', () => {
    const valueMessage = (value: string) => messages(dealSchema, { ...deal, value }).value
    expect(valueMessage('0')).toBeUndefined()
    expect(valueMessage('999,999,999')).toBeUndefined()
    expect(valueMessage('')).toBe('Enter a value of $0 or more')
    expect(valueMessage('-1')).toBe('Enter a value of $0 or more')
    expect(valueMessage('1,000,000,000')).toBe('Enter a value of $999,999,999 or less')
    expect(valueMessage('12.50')).toBe('Enter a value in whole dollars')
  })

  it('takes a probability in whole percent from 0% to 100%', () => {
    const probabilityMessage = (probability: string) => messages(dealSchema, { ...deal, probability }).probability
    expect(probabilityMessage('0')).toBeUndefined()
    expect(probabilityMessage('100%')).toBeUndefined()
    for (const wrong of ['101', '-1', '12.5', '', 'high']) {
      expect(probabilityMessage(wrong)).toBe('Enter a probability from 0% to 100%')
    }
  })

  it('sends numbers for the value and probability', () => {
    expect(dealToInput({ ...deal, name: ' Brightline renewal ', organization_id: 4 })).toEqual({
      name: 'Brightline renewal',
      main_contact_id: 3,
      organization_id: 4,
      stage: 'proposal',
      value: 12_500,
      probability: 50,
      close_date: '2027-01-31',
    })
  })
})

describe('combineDateTime', () => {
  it('is the moment a date and a time stand for on this computer', () => {
    expect(combineDateTime('2026-12-15', '14:30')).toEqual(new Date(2026, 11, 15, 14, 30))
    expect(combineDateTime('2026-12-15', ' 9:05 ')).toEqual(new Date(2026, 11, 15, 9, 5))
  })

  it('is nothing when the date or the time is incomplete', () => {
    expect(combineDateTime('2026-12-15', '24:00')).toBeNull()
    expect(combineDateTime('2026-12-15', '')).toBeNull()
    expect(combineDateTime('', '14:30')).toBeNull()
  })
})

describe('activity form', () => {
  const activity: ActivityValues = {
    type: 'call',
    description: 'Talked through the renewal terms',
    date: '2026-12-15',
    time: '14:30',
    follow_up_date: null,
    follow_up_done: false,
  }

  beforeEach(() => {
    // Only Date is faked: "now" is 15 Dec 2026, 14:30:20.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 14, 30, 20))
  })
  afterEach(() => vi.useRealTimers())

  it('takes an activity that happened up to now', () => {
    expect(messages(activitySchema, activity)).toEqual({})
    // A minute ahead is allowed, for small clock differences.
    expect(messages(activitySchema, { ...activity, time: '14:31' })).toEqual({})
  })

  it('needs a type and a description', () => {
    expect(messages(activitySchema, { ...activity, type: 'meeting', description: '  ' })).toEqual({
      type: 'Choose a type',
      description: 'Enter a description',
    })
    expect(messages(activitySchema, { ...activity, description: long(5001) })).toEqual({
      description: 'Use 5,000 characters or fewer',
    })
  })

  it('needs when it happened, as a date and a time', () => {
    expect(messages(activitySchema, { ...activity, date: '' })).toEqual({ date: 'Enter when it happened' })
    expect(messages(activitySchema, { ...activity, time: '2.30pm' })).toEqual({ time: 'Enter a time such as 14:30' })
  })

  it('refuses a time in the future', () => {
    expect(messages(activitySchema, { ...activity, time: '14:32' })).toEqual({
      time: "The time can't be in the future",
    })
    expect(messages(activitySchema, { ...activity, date: '2026-12-16', time: '09:00' })).toEqual({
      time: "The time can't be in the future",
    })
  })

  it('sends the time it happened only when the user changed it', () => {
    expect(activityToInput(activity, { happenedChanged: false })).toEqual({
      type: 'call',
      description: 'Talked through the renewal terms',
      follow_up_date: null,
      follow_up_done: false,
    })
    expect(activityToInput({ ...activity, time: '09:05' }, { happenedChanged: true }).occurred_at).toBe(
      new Date(2026, 11, 15, 9, 5).toISOString(),
    )
  })

  it('keeps a follow-up done only while it has a follow-up date', () => {
    const done = { ...activity, follow_up_done: true }
    expect(activityToInput({ ...done, follow_up_date: '2026-12-18' }, { happenedChanged: false })).toMatchObject({
      follow_up_date: '2026-12-18',
      follow_up_done: true,
    })
    expect(activityToInput({ ...done, follow_up_date: '' }, { happenedChanged: false })).toMatchObject({
      follow_up_date: null,
      follow_up_done: false,
    })
  })
})
