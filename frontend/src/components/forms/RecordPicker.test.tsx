import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { matchOptions, MAX_MATCHES, RecordPicker, type PickerOption } from './RecordPicker'

const CONTACTS: PickerOption[] = Array.from({ length: 2000 }, (_, i) => ({
  id: i + 1,
  name: `Contact ${i + 1}`,
  hint: i % 2 ? 'Brightline Logistics' : 'Quillsoft',
}))

describe('matchOptions', () => {
  it('gives at most 50 matches', () => {
    expect(matchOptions(CONTACTS, '')).toHaveLength(MAX_MATCHES)
    expect(matchOptions(CONTACTS, 'contact')).toHaveLength(MAX_MATCHES)
  })

  it('matches the name or the hint, ignoring case', () => {
    expect(matchOptions(CONTACTS, 'CONTACT 1999').map((o) => o.id)).toEqual([1999])
    expect(matchOptions(CONTACTS, 'quill').every((o) => o.hint === 'Quillsoft')).toBe(true)
  })
})

function Picker({ optional }: { optional?: boolean }) {
  const [value, setValue] = useState<number | null>(3)
  return (
    <>
      <RecordPicker
        id="contact"
        options={CONTACTS}
        value={value}
        onChange={(id) => setValue(id)}
        placeholder="Choose a contact"
        searchPlaceholder="Search contacts"
        optional={optional}
      />
      <output data-testid="value">{String(value)}</output>
    </>
  )
}

describe('RecordPicker', () => {
  it('shows the chosen record, searches, and picks another', async () => {
    const user = userEvent.setup()
    render(<Picker />)
    expect(screen.getByRole('combobox')).toHaveTextContent('Contact 3')
    await user.click(screen.getByRole('combobox'))
    expect(screen.getAllByRole('option')).toHaveLength(MAX_MATCHES)
    await user.type(screen.getByPlaceholderText('Search contacts'), '1234')
    await user.click(screen.getByRole('option', { name: /Contact 1234/ }))
    expect(screen.getByTestId('value')).toHaveTextContent('1234')
  })

  it('while open, it names the popup it controls, where the search has the focus', async () => {
    const user = userEvent.setup()
    render(<Picker />)
    const picker = screen.getByRole('combobox')
    expect(picker).toHaveAttribute('aria-expanded', 'false')
    expect(picker).not.toHaveAttribute('aria-controls')

    await user.click(picker)
    const popup = screen.getByRole('dialog')
    expect(picker).toHaveAttribute('aria-expanded', 'true')
    expect(picker).toHaveAttribute('aria-controls', popup.id)
    expect(within(popup).getByPlaceholderText('Search contacts')).toHaveFocus()
  })

  it('Esc closes it and forgets the search', async () => {
    const user = userEvent.setup()
    render(<Picker />)
    const picker = screen.getByRole('combobox')
    await user.click(picker)
    await user.type(screen.getByPlaceholderText('Search contacts'), 'nobody')
    expect(screen.getByText('No matches')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(picker).toHaveAttribute('aria-expanded', 'false')
    expect(picker).toHaveTextContent('Contact 3')

    await user.click(picker)
    expect(screen.getByPlaceholderText('Search contacts')).toHaveValue('')
    expect(screen.getAllByRole('option')).toHaveLength(MAX_MATCHES)
  })

  it('offers None where the field is optional', async () => {
    const user = userEvent.setup()
    render(<Picker optional />)
    await user.click(screen.getByRole('combobox'))
    await user.click(screen.getByRole('option', { name: 'None' }))
    expect(screen.getByTestId('value')).toHaveTextContent('null')
    expect(screen.getByRole('combobox')).toHaveTextContent('Choose a contact')
  })
})
