import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Segmented } from './Segmented'

type Size = 'small' | 'large'

/** A Segmented that keeps its choice, as a form does, and reports each change. */
function Sizes({ onChange }: { onChange: (value: Size) => void }) {
  const [value, setValue] = useState<Size>('small')
  return (
    <Segmented
      label="Size"
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange(next)
      }}
      options={[
        { value: 'small', label: 'S', ariaLabel: 'Small' },
        { value: 'large', label: 'Large' },
      ]}
    />
  )
}

function setup() {
  const onChange = vi.fn()
  const user = userEvent.setup()
  render(<Sizes onChange={onChange} />)
  const option = (name: string) => within(screen.getByRole('radiogroup', { name: 'Size' })).getByRole('radio', { name })
  return { user, onChange, option }
}

describe('Segmented', () => {
  it('shows the options in a named group, with the chosen one checked', () => {
    const { option } = setup()
    expect(option('Small')).toHaveAttribute('aria-checked', 'true')
    expect(option('Large')).toHaveAttribute('aria-checked', 'false')
  })

  it('choosing another option chooses it', async () => {
    const { user, onChange, option } = setup()
    await user.click(option('Large'))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('large')
    expect(option('Large')).toHaveAttribute('aria-checked', 'true')
    expect(option('Small')).toHaveAttribute('aria-checked', 'false')
  })

  it('clicking the chosen option again keeps it chosen', async () => {
    const { user, onChange, option } = setup()
    await user.click(option('Small'))
    expect(onChange).not.toHaveBeenCalled()
    expect(option('Small')).toHaveAttribute('aria-checked', 'true')
  })
})
