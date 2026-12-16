import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Toggle } from './toggle'

describe('Toggle', () => {
  it('is pressed and unpressed in turn', async () => {
    const user = userEvent.setup()
    render(
      <Toggle aria-label="Show lost deals" variant="outline" size="sm">
        Lost
      </Toggle>,
    )
    const toggle = screen.getByRole('button', { name: 'Show lost deals' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
  })
})
