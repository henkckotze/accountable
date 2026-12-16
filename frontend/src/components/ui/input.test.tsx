import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Input } from './input'

describe('Input', () => {
  it('takes what is typed', async () => {
    const user = userEvent.setup()
    render(<Input aria-label="Name" placeholder="Acme" />)
    const input = screen.getByRole('textbox', { name: 'Name' })
    expect(input).toHaveAttribute('placeholder', 'Acme')
    await user.type(input, 'Brightline')
    expect(input).toHaveValue('Brightline')
  })

  it('passes on its type and its invalid state', () => {
    render(<Input aria-label="Email" type="email" aria-invalid />)
    const input = screen.getByRole('textbox', { name: 'Email' })
    expect(input).toHaveAttribute('type', 'email')
    expect(input).toBeInvalid()
  })
})
