import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CloseDate } from './CloseDate'

const TODAY = '2026-12-15'

describe('CloseDate (spec 3, Late deals)', () => {
  afterEach(() => vi.useRealTimers())

  it('an open deal closing later shows its date, not late', () => {
    render(<CloseDate deal={{ stage: 'proposal', close_date: '2027-01-29' }} today={TODAY} />)
    expect(screen.getByText('29 Jan 2027')).toBeInTheDocument()
    expect(screen.queryByText('Late')).not.toBeInTheDocument()
  })

  it('an open deal closing today is not late', () => {
    render(<CloseDate deal={{ stage: 'negotiation', close_date: TODAY }} today={TODAY} />)
    expect(screen.queryByText('Late')).not.toBeInTheDocument()
  })

  it('an open deal past its close date shows Late beside the date', () => {
    render(<CloseDate deal={{ stage: 'proposal', close_date: '2026-12-14' }} today={TODAY} />)
    expect(screen.getByText('14 Dec 2026')).toBeInTheDocument()
    expect(screen.getByText('Late')).toBeInTheDocument()
  })

  it('a won or lost deal is never late', () => {
    render(
      <>
        <CloseDate deal={{ stage: 'won', close_date: '2026-11-02' }} today={TODAY} />
        <CloseDate deal={{ stage: 'lost', close_date: '2026-10-20' }} today={TODAY} />
      </>,
    )
    expect(screen.getByText('2 Nov 2026')).toBeInTheDocument()
    expect(screen.getByText('20 Oct 2026')).toBeInTheDocument()
    expect(screen.queryByText('Late')).not.toBeInTheDocument()
  })

  it("goes by the computer's date when no today is given", () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 0))
    render(<CloseDate deal={{ stage: 'new', close_date: '2026-12-14' }} />)
    expect(screen.getByText('Late')).toBeInTheDocument()
  })
})
