import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DateField } from './DateField'

type Props = Partial<ComponentProps<typeof DateField>>

/** A labelled date field that keeps the date chosen in it, as a form does. */
function CloseDate({ value: initial = '', ...props }: Props) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <label htmlFor="close">Close date</label>
      <DateField id="close" value={value} onChange={setValue} {...props} />
    </>
  )
}

const field = () => screen.getByRole('button', { name: 'Close date' })

describe('DateField', () => {
  afterEach(() => vi.useRealTimers())

  it('shows the date as "18 Dec 2026", or the placeholder when there is none', () => {
    const { unmount } = render(<CloseDate value="2026-12-18" />)
    expect(field()).toHaveTextContent('18 Dec 2026')
    unmount()
    render(<CloseDate placeholder="No follow-up" />)
    expect(field()).toHaveTextContent('No follow-up')
  })

  it('opening the calendar puts focus on the chosen date, and the arrow keys move from there', async () => {
    const user = userEvent.setup()
    render(<CloseDate value="2026-12-18" />)
    await user.click(field())
    expect(screen.getByRole('button', { name: /December 18th, 2026/ })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('button', { name: /December 19th, 2026/ })).toHaveFocus()
  })

  it('with no date, opening the calendar puts focus on today', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 14, 30))
    const user = userEvent.setup()
    render(<CloseDate />)
    await user.click(field())
    expect(screen.getByRole('button', { name: /December 15th, 2026/ })).toHaveFocus()
  })

  it('choosing a day shows it and closes the calendar, with focus back on the field', async () => {
    const user = userEvent.setup()
    render(<CloseDate value="2026-12-18" />)
    await user.click(field())
    await user.click(screen.getByRole('button', { name: /December 22nd, 2026/ }))
    expect(field()).toHaveTextContent('22 Dec 2026')
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()
    expect(field()).toHaveFocus()
  })

  it('a clearable date can be cleared', async () => {
    const user = userEvent.setup()
    render(<CloseDate value="2026-12-18" placeholder="No follow-up" clearable />)
    await user.click(screen.getByRole('button', { name: 'Clear the date' }))
    expect(field()).toHaveTextContent('No follow-up')
    expect(screen.queryByRole('button', { name: 'Clear the date' })).not.toBeInTheDocument()
  })

  it('a wrong date is read out with its message', () => {
    render(
      <>
        <CloseDate invalid describedBy="close-error" />
        <p id="close-error">Choose a close date</p>
      </>,
    )
    expect(field()).toHaveAccessibleDescription('Choose a close date')
  })
})
