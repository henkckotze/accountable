import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './button'

describe('Button', () => {
  it("doesn't send the form it's in, unless it's the submit button", async () => {
    const user = userEvent.setup()
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(
      <form onSubmit={submit}>
        <Button variant="outline">Cancel</Button>
        <Button type="submit">Save changes</Button>
      </form>,
    )
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(submit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('can be not clicked while it is disabled', async () => {
    const user = userEvent.setup()
    const click = vi.fn()
    render(
      <Button disabled onClick={click}>
        Saving
      </Button>,
    )
    await user.click(screen.getByRole('button', { name: 'Saving' }))
    expect(click).not.toHaveBeenCalled()
  })

  it('can give its look to a link', () => {
    render(
      <Button asChild variant="link">
        <a href="/deals">Back to deals</a>
      </Button>,
    )
    const link = screen.getByRole('link', { name: 'Back to deals' })
    expect(link).toHaveAttribute('href', '/deals')
    expect(link).not.toHaveAttribute('type')
  })
})
