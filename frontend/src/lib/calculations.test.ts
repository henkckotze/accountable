// The same examples the backend checks (backend/tests/test_calculations.py), so both sides agree.
import { describe, expect, it } from 'vitest'

import examples from '../../../shared/calculation-examples.json'
import { expectedRevenue, isLate, totals, USUAL_PROBABILITY } from './deals'
import { followUpState } from './followups'
import { formatMoney } from './format'
import type { Stage } from './types'

describe('the shared calculation examples', () => {
  it('usual probabilities', () => {
    expect(USUAL_PROBABILITY).toEqual(examples.usual_probability)
  })

  it.each(examples.expected_revenue)('expected revenue of $value at $probability%', (example) => {
    const expected = expectedRevenue(example.value, example.probability)
    expect(expected).toBeCloseTo(example.expected, 9)
    expect(formatMoney(expected)).toBe(example.shown)
  })

  it.each(examples.totals)('totals: $about', (example) => {
    const result = totals(example.deals)
    expect(result.value).toBe(example.value)
    expect(result.expected).toBeCloseTo(example.expected, 9)
    expect(formatMoney(result.expected)).toBe(example.shown)
  })

  it.each(examples.lateness)('a $stage deal closing $close_date: late $late', (example) => {
    expect(isLate(example.stage as Stage, example.close_date, examples.today)).toBe(example.late)
  })

  it.each(examples.follow_ups)('a follow-up on $follow_up_date, done $done: $state', (example) => {
    expect(followUpState(example.follow_up_date, example.done, examples.today)).toBe(example.state)
  })
})
