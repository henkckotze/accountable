import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './alert-dialog'

function DeleteDeal({ onDelete }: { onDelete: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger>Delete</AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia>!</AlertDialogMedia>
          <AlertDialogTitle>Delete Brightline renewal?</AlertDialogTitle>
          <AlertDialogDescription>Its 3 activities will be deleted too.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onDelete}>
            Delete deal
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

async function open() {
  const user = userEvent.setup()
  const onDelete = vi.fn()
  render(<DeleteDeal onDelete={onDelete} />)
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  return { user, onDelete }
}

describe('AlertDialog', () => {
  it('asks first, saying what will happen', async () => {
    await open()
    const dialog = screen.getByRole('alertdialog', { name: 'Delete Brightline renewal?' })
    expect(dialog).toHaveAccessibleDescription('Its 3 activities will be deleted too.')
  })

  it('Cancel closes it and does nothing', async () => {
    const { user, onDelete } = await open()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('the action goes ahead and closes it', async () => {
    const { user, onDelete } = await open()
    await user.click(screen.getByRole('button', { name: 'Delete deal' }))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
})
