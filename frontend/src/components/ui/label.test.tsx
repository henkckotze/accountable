import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Label } from './label'

describe('Label', () => {
  it('names the field it is for, and clicking it puts the cursor there', async () => {
    const user = userEvent.setup()
    render(
      <>
        <Label htmlFor="website">Website</Label>
        <input id="website" />
      </>,
    )
    const field = screen.getByLabelText('Website')
    await user.click(screen.getByText('Website'))
    expect(field).toHaveFocus()
  })
})
