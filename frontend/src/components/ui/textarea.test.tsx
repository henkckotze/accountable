import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Textarea } from './textarea'

describe('Textarea', () => {
  it('takes text over several lines', async () => {
    const user = userEvent.setup()
    render(<Textarea aria-label="Notes" />)
    const notes = screen.getByRole('textbox', { name: 'Notes' })
    await user.type(notes, 'First line{Enter}Second line')
    expect(notes).toHaveValue('First line\nSecond line')
  })
})
