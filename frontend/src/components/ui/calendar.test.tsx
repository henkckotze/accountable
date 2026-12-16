import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Calendar } from './calendar'

const DEC_15 = new Date(2026, 11, 15)

/** A day's button, read as "Today, ..." when the tests happen to run on that day. */
const day = (label: string) => new RegExp(`^(Today, )?${label}$`)

/** A calendar as the date fields use it: one date, weeks starting on Monday. */
function setup(
  props: {
    autoFocus?: boolean
    captionLayout?: 'label' | 'dropdown'
    startMonth?: Date
    endMonth?: Date
    showWeekNumber?: boolean
  } = {},
) {
  const onSelect = vi.fn()
  render(
    <Calendar mode="single" weekStartsOn={1} selected={DEC_15} defaultMonth={DEC_15} onSelect={onSelect} {...props} />,
  )
  return { user: userEvent.setup(), onSelect }
}

describe('Calendar', () => {
  it('shows the month of the chosen date, with weeks starting on Monday', () => {
    setup()
    const grid = screen.getByRole('grid', { name: 'December 2026' })
    // The weekday names are hidden from screen readers, which read each day's full name instead.
    expect(within(grid).getAllByRole('columnheader', { hidden: true })[0]).toHaveAccessibleName('Monday')
    expect(screen.getByRole('button', { name: day('Tuesday, December 15th, 2026, selected') })).toBeInTheDocument()
  })

  it('chooses the day that is clicked', async () => {
    const { user, onSelect } = setup()
    await user.click(screen.getByRole('button', { name: day('Friday, December 18th, 2026') }))
    expect(onSelect).toHaveBeenCalledWith(
      new Date(2026, 11, 18),
      new Date(2026, 11, 18),
      expect.anything(),
      expect.anything(),
    )
  })

  it('moves to the next and the previous month', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Go to the Next Month' }))
    expect(screen.getByRole('grid', { name: 'January 2027' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Go to the Previous Month' }))
    await user.click(screen.getByRole('button', { name: 'Go to the Previous Month' }))
    expect(screen.getByRole('grid', { name: 'November 2026' })).toBeInTheDocument()
  })

  it('puts the keyboard on the chosen date when it opens', () => {
    setup({ autoFocus: true })
    expect(screen.getByRole('button', { name: day('Tuesday, December 15th, 2026, selected') })).toHaveFocus()
  })

  it('moves day by day with the arrow keys', async () => {
    const { user } = setup({ autoFocus: true })
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: day('Wednesday, December 16th, 2026') })).toHaveFocus()
  })

  it('can offer month and year lists, with short month names', async () => {
    const { user } = setup({ captionLayout: 'dropdown', startMonth: new Date(2025, 0), endMonth: new Date(2027, 11) })
    const month = screen.getByRole('combobox', { name: 'Choose the Month' })
    expect(within(month).getByRole('option', { name: 'Dec' })).toBeInTheDocument()
    await user.selectOptions(month, 'Mar')
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Choose the Year' })).toHaveValue('2026')
  })

  it('can show week numbers', () => {
    setup({ showWeekNumber: true })
    expect(screen.getByRole('rowheader', { name: 'Week 51' })).toHaveTextContent('51')
  })
})
