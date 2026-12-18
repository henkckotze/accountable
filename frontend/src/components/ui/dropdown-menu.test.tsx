import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu'

function SizeMenu({ onRename }: { onRename: () => void }) {
  const [size, setSize] = useState('small')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Options</DropdownMenuTrigger>
      <DropdownMenuContent aria-label="Options">
        <DropdownMenuItem onSelect={onRename}>Rename</DropdownMenuItem>
        <DropdownMenuItem disabled>Archive</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel id="size">Size</DropdownMenuLabel>
        <DropdownMenuRadioGroup aria-labelledby="size" value={size} onValueChange={setSize}>
          <DropdownMenuRadioItem value="small">Small</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="large">Large</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

describe('DropdownMenu', () => {
  it('opens from its button, and an item runs and closes it', async () => {
    const onRename = vi.fn()
    const user = userEvent.setup()
    render(<SizeMenu onRename={onRename} />)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    expect(onRename).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('a disabled item does nothing', async () => {
    const user = userEvent.setup()
    render(<SizeMenu onRename={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Options' }))
    expect(await screen.findByRole('menuitem', { name: 'Archive' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('ticks the current choice, and a new choice moves the tick', async () => {
    const user = userEvent.setup()
    render(<SizeMenu onRename={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Options' }))
    expect(screen.getByRole('group', { name: 'Size' })).toBeInTheDocument()
    expect(await screen.findByRole('menuitemradio', { name: 'Small' })).toBeChecked()
    await user.click(screen.getByRole('menuitemradio', { name: 'Large' }))
    await user.click(screen.getByRole('button', { name: 'Options' }))
    expect(await screen.findByRole('menuitemradio', { name: 'Large' })).toBeChecked()
    expect(screen.getByRole('menuitemradio', { name: 'Small' })).not.toBeChecked()
  })

  it('the arrow keys move through the items, and Esc closes it', async () => {
    const user = userEvent.setup()
    render(<SizeMenu onRename={vi.fn()} />)
    screen.getByRole('button', { name: 'Options' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('menu', { name: 'Options' })).toBeInTheDocument()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitemradio', { name: 'Small' })).toHaveFocus() // the disabled item is skipped
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
