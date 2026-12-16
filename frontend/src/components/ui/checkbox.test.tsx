import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox } from './checkbox'

function Done({ onChange }: { onChange: (checked: boolean) => void }) {
  const [checked, setChecked] = useState(false)
  return (
    <Checkbox
      aria-label="Follow-up done"
      checked={checked}
      onCheckedChange={(value) => {
        setChecked(value === true)
        onChange(value === true)
      }}
    />
  )
}

describe('Checkbox', () => {
  it('ticks and unticks', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Done onChange={onChange} />)
    const box = screen.getByRole('checkbox', { name: 'Follow-up done' })
    expect(box).not.toBeChecked()
    await user.click(box)
    expect(box).toBeChecked()
    await user.keyboard(' ')
    expect(box).not.toBeChecked()
    expect(onChange.mock.calls).toEqual([[true], [false]])
  })

  it("can't be ticked while it is disabled", async () => {
    const user = userEvent.setup()
    render(<Checkbox aria-label="Follow-up done" disabled />)
    const box = screen.getByRole('checkbox', { name: 'Follow-up done' })
    await user.click(box)
    expect(box).not.toBeChecked()
  })
})
