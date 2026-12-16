import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { Toaster } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jsonResponse, renderWithApp, stubApi, type ApiRequest } from '@/test/render'
import { DeleteDialogView, DeleteRecordDialog, type DeleteTarget } from './DeleteDialog'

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
    expect(text).toContain(
      "Delete Sarah Chen?The 6 activities logged on this contact will be deleted too. This can't be undone.",
    )
  })

  it('a deal: its activities are deleted too', () => {
    const { text } = show({ kind: 'deal', name: 'Brightline renewal', impact: { activities: 5 } })
    expect(text).toContain(
      "Delete Brightline renewal?The 5 activities logged on this deal will be deleted too. This can't be undone.",
    )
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

  it('following one of the deals closes the dialog', async () => {
    const user = userEvent.setup()
    const deals = [{ id: 10, name: 'Brightline renewal' }]
    const { onOpenChange } = show(
      { kind: 'contact', name: 'Sarah Chen', impact: { activities: 0, blocking_deals: deals } },
      { blockedBy: deals },
    )
    await user.click(screen.getByRole('link', { name: 'Brightline renewal' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("can't delete while the counts are loading", () => {
    show({ kind: 'deal', name: 'Brightline renewal' }, { loading: true })
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })
})

describe('DeleteRecordDialog', () => {
  afterEach(() => vi.unstubAllGlobals())

  function setup(props: Pick<Parameters<typeof DeleteRecordDialog>[0], 'kind' | 'id' | 'name'>) {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const onDeleted = vi.fn()
    renderWithApp(
      <>
        <DeleteRecordDialog {...props} open onOpenChange={onOpenChange} onDeleted={onDeleted} />
        <Toaster />
      </>,
    )
    return { user, onOpenChange, onDeleted }
  }

  const dialog = () => screen.getByRole('alertdialog')
  const deleted = (requests: ApiRequest[]) => requests.filter((request) => request.method === 'DELETE')

  it('checks what the delete affects, then deletes, says so and goes on', async () => {
    let answer: (response: Response) => void = () => {}
    const requests = stubApi(({ method }) =>
      method === 'DELETE'
        ? new Response(null, { status: 204 })
        : new Promise<Response>((resolve) => (answer = resolve)),
    )
    const { user, onOpenChange, onDeleted } = setup({ kind: 'deal', id: 7, name: 'Brightline renewal' })
    expect(dialog()).toHaveTextContent('Checking what else this affects.')
    expect(within(dialog()).getByRole('button', { name: 'Delete' })).toBeDisabled()

    await vi.waitFor(() => expect(requests[0]).toMatchObject({ method: 'GET', path: '/deals/7/delete-impact' }))
    answer(jsonResponse({ activities: 5 }))
    expect(await within(dialog()).findByText(/The 5 activities logged on this deal/)).toBeInTheDocument()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))

    expect(await screen.findByText('Deal deleted')).toBeInTheDocument()
    expect(deleted(requests)).toEqual([{ method: 'DELETE', path: '/deals/7', body: undefined }])
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onDeleted).toHaveBeenCalledOnce()
  })

  it('a contact who is the main contact on deals lists them, and offers only Close', async () => {
    const requests = stubApi(() =>
      jsonResponse({ activities: 2, blocking_deals: [{ id: 7, name: 'Brightline renewal' }] }),
    )
    setup({ kind: 'contact', id: 3, name: 'Sarah Chen' })
    expect(await screen.findByText('Sarah Chen is the main contact on these deals.')).toBeInTheDocument()
    expect(within(dialog()).getByRole('link', { name: 'Brightline renewal' })).toHaveAttribute('href', '/deals/7')
    expect(within(dialog()).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    expect(requests).toEqual([{ method: 'GET', path: '/contacts/3/delete-impact', body: undefined }])
  })

  it('a contact who became a main contact meanwhile: the refused delete lists the deals', async () => {
    stubApi(({ method }) =>
      method === 'DELETE'
        ? jsonResponse(
            { detail: 'Sarah Chen is the main contact', deals: [{ id: 7, name: 'Brightline renewal' }] },
            409,
          )
        : jsonResponse({ activities: 2, blocking_deals: [] }),
    )
    const { user, onOpenChange, onDeleted } = setup({ kind: 'contact', id: 3, name: 'Sarah Chen' })
    await user.click(await within(dialog()).findByRole('button', { name: 'Delete' }))
    await vi.waitFor(() => expect(dialog()).toHaveTextContent('Sarah Chen is the main contact on these deals.'))
    expect(within(dialog()).getByRole('link', { name: 'Brightline renewal' })).toBeInTheDocument()
    expect(onDeleted).not.toHaveBeenCalled()

    await user.click(within(dialog()).getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('a delete that fails says so, and nothing goes on', async () => {
    stubApi(({ method }) => (method === 'DELETE' ? jsonResponse({}, 500) : jsonResponse({ contacts: 4, deals: 3 })))
    const { user, onDeleted } = setup({ kind: 'organization', id: 1, name: 'Brightline Logistics' })
    expect(await within(dialog()).findByText(/Its 4 contacts and 3 deals will be kept/)).toBeInTheDocument()
    await user.click(within(dialog()).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText("Couldn't delete the organization. Try again.")).toBeInTheDocument()
    expect(onDeleted).not.toHaveBeenCalled()
  })
})
