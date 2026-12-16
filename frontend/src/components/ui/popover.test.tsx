import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from './popover'

function CloseDateHelp({ container }: { container?: HTMLElement | null }) {
  return (
    <Popover>
      <PopoverAnchor asChild>
        <span>Close date</span>
      </PopoverAnchor>
      <PopoverTrigger>What is this?</PopoverTrigger>
      <PopoverContent container={container} aria-label="About close dates">
        <PopoverHeader>
          <PopoverTitle>Close date</PopoverTitle>
          <PopoverDescription>When the deal is expected to close.</PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  )
}

describe('Popover', () => {
  it('opens from its button and closes with Escape', async () => {
    const user = userEvent.setup()
    render(<CloseDateHelp />)
    const trigger = screen.getByRole('button', { name: 'What is this?' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('dialog', { name: 'About close dates' })).toHaveTextContent(
      'Close dateWhen the deal is expected to close.',
    )
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens inside the element given, such as the dialog it belongs to', async () => {
    const user = userEvent.setup()
    const host = document.createElement('div')
    document.body.append(host)
    render(<CloseDateHelp container={host} />)
    await user.click(screen.getByRole('button', { name: 'What is this?' }))
    expect(host).toContainElement(screen.getByRole('dialog', { name: 'About close dates' }))
    host.remove()
  })
})
