import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ToggleGroup, ToggleGroupItem } from './toggle-group'

describe('ToggleGroup', () => {
  it('chooses one option from a few', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <ToggleGroup
        type="single"
        aria-label="Status"
        variant="outline"
        defaultValue="lead"
        onValueChange={onValueChange}
      >
        <ToggleGroupItem value="lead">Leads</ToggleGroupItem>
        <ToggleGroupItem value="customer">Customers</ToggleGroupItem>
      </ToggleGroup>,
    )
    expect(screen.getByRole('radio', { name: 'Leads' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Customers' }))
    expect(screen.getByRole('radio', { name: 'Customers' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Leads' })).not.toBeChecked()
    expect(onValueChange).toHaveBeenCalledWith('customer')
  })

  it('can let several options be on at once, each with a size of its own', async () => {
    const user = userEvent.setup()
    render(
      <ToggleGroup type="multiple" aria-label="Types" spacing={2}>
        <ToggleGroupItem value="call" size="sm">
          Calls
        </ToggleGroupItem>
        <ToggleGroupItem value="email" size="sm">
          Emails
        </ToggleGroupItem>
      </ToggleGroup>,
    )
    await user.click(screen.getByRole('button', { name: 'Calls' }))
    await user.click(screen.getByRole('button', { name: 'Emails' }))
    expect(screen.getByRole('button', { name: 'Calls' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Emails' })).toHaveAttribute('aria-pressed', 'true')
  })
})
