import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { DeleteDialogView, type DeleteTarget } from './DeleteDialog'

function show(target: DeleteTarget, extra: Partial<Parameters<typeof DeleteDialogView>[0]> = {}) {
  const onConfirm = vi.fn()
  const onOpenChange = vi.fn()
  render(
    <MemoryRouter>
      <DeleteDialogView open target={target} onConfirm={onConfirm} onOpenChange={onOpenChange} {...extra} />
    </MemoryRouter>,
  )
  return { onConfirm, onOpenChange, text: screen.getByRole('alertdialog').textContent }
}

describe('DeleteDialog (spec 3, Deleting)', () => {
  it('an organization: its contacts and deals are kept', () => {
    const { text } = show({ kind: 'organization', name: 'Brightline Logistics', impact: { contacts: 4, deals: 3 } })
    expect(text).toContain(
      "Delete Brightline Logistics?Its 4 contacts and 3 deals will be kept, with no organization. This can't be undone.",
    )
  })

  it('an organization with one contact and no deals', () => {
    const { text } = show({ kind: 'organization', name: 'Juniper & Co', impact: { contacts: 1, deals: 0 } })
    expect(text).toContain("Its 1 contact will be kept, with no organization. This can't be undone.")
  })

  it('an organization with nothing linked leaves that sentence out', () => {
    const { text } = show({ kind: 'organization', name: 'Juniper & Co', impact: { contacts: 0, deals: 0 } })
    expect(text).toContain("Delete Juniper & Co?This can't be undone.")
    expect(text).not.toContain('will be kept')
  })

  it('a contact: their activities are deleted too', () => {
    const { text } = show({ kind: 'contact', name: 'Sarah Chen', impact: { activities: 6, blocking_deals: [] } })
    expect(text).toContain("Delete Sarah Chen?The 6 activities logged on this contact will be deleted too. This can't be undone.")
  })

  it('a deal: its activities are deleted too', () => {
    const { text } = show({ kind: 'deal', name: 'Brightline renewal', impact: { activities: 5 } })
    expect(text).toContain("Delete Brightline renewal?The 5 activities logged on this deal will be deleted too. This can't be undone.")
  })

  it('with one activity, says activity', () => {
    const { text } = show({ kind: 'deal', name: 'Brightline renewal', impact: { activities: 1 } })
    expect(text).toContain('The 1 activity logged on this deal will be deleted too.')
  })

  it('with no activities, leaves that sentence out', () => {
    const { text } = show({ kind: 'contact', name: 'Sarah Chen', impact: { activities: 0, blocking_deals: [] } })
    expect(text).toContain("Delete Sarah Chen?This can't be undone.")
    expect(text).not.toContain('activities')
  })

  it('an activity', () => {
    const { text } = show({ kind: 'activity', type: 'call' })
    expect(text).toContain("Delete this call?This can't be undone.")
  })

  it('confirms with Delete', async () => {
    const user = userEvent.setup()
    const { onConfirm } = show({ kind: 'deal', name: 'Brightline renewal', impact: { activities: 0 } })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('a main contact: lists the deals as links and offers only Close', async () => {
    const user = userEvent.setup()
    const deals = [
      { id: 10, name: 'Brightline renewal' },
      { id: 11, name: 'Depot scanners' },
    ]
    const { text, onConfirm, onOpenChange } = show(
      { kind: 'contact', name: 'Sarah Chen', impact: { activities: 3, blocking_deals: deals } },
      { blockedBy: deals },
    )
    expect(text).toContain(
      'Sarah Chen is the main contact on these deals.Give each one another main contact before deleting this contact.',
    )
    expect(screen.getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/10')
    expect(screen.getByRole('link', { name: 'Depot scanners' })).toHaveAttribute('href', '/deals/11')
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Close'])
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it("can't delete while the counts are loading", () => {
    show({ kind: 'deal', name: 'Brightline renewal' }, { loading: true })
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })
})
