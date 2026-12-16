import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from './command'

function ContactSearch({ onSelect }: { onSelect: (name: string) => void }) {
  return (
    <>
      <CommandInput placeholder="Search contacts" />
      <CommandList>
        <CommandEmpty>No contacts found.</CommandEmpty>
        <CommandGroup heading="Contacts">
          <CommandItem onSelect={() => onSelect('Sarah Chen')}>
            Sarah Chen
            <CommandShortcut>Lead</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => onSelect('Tom Price')}>Tom Price</CommandItem>
        </CommandGroup>
        <CommandSeparator />
      </CommandList>
    </>
  )
}

describe('Command', () => {
  it('narrows the list as the user types, and chooses the item picked', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <Command label="Contacts">
        <ContactSearch onSelect={onSelect} />
      </Command>,
    )
    expect(screen.getAllByRole('option')).toHaveLength(2)
    await user.type(screen.getByRole('combobox'), 'tom')
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Tom Price'])
    await user.click(screen.getByRole('option', { name: 'Tom Price' }))
    expect(onSelect).toHaveBeenCalledWith('Tom Price')
  })

  it('says so when nothing matches', async () => {
    const user = userEvent.setup()
    render(
      <Command label="Contacts">
        <ContactSearch onSelect={() => {}} />
      </Command>,
    )
    await user.type(screen.getByRole('combobox'), 'zzz')
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByText('No contacts found.')).toBeInTheDocument()
  })

  it('can open as a dialog, with a title for screen readers', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(
      <CommandDialog open title="Find a contact" description="Search by name">
        <ContactSearch onSelect={onSelect} />
      </CommandDialog>,
    )
    expect(screen.getByRole('dialog', { name: 'Find a contact' })).toHaveAccessibleDescription('Search by name')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenCalledWith('Tom Price')
  })

  it("has a dialog's usual title and Close button unless told otherwise", () => {
    render(
      <CommandDialog open showCloseButton={false}>
        <ContactSearch onSelect={() => {}} />
      </CommandDialog>,
    )
    expect(screen.getByRole('dialog', { name: 'Command Palette' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
  })
})
