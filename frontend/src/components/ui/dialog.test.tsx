import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Button } from './button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog'

function NewDeal({
  showCloseButton = true,
  footerClose = false,
}: {
  showCloseButton?: boolean
  footerClose?: boolean
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>New deal</Button>
      </DialogTrigger>
      <DialogContent showCloseButton={showCloseButton}>
        <DialogHeader>
          <DialogTitle>New deal</DialogTitle>
          <DialogDescription>Add a deal to the pipeline.</DialogDescription>
        </DialogHeader>
        <DialogFooter showCloseButton={footerClose}>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

async function open(ui: React.ReactElement) {
  const user = userEvent.setup()
  render(ui)
  await user.click(screen.getByRole('button', { name: 'New deal' }))
  return user
}

describe('Dialog', () => {
  it('opens from its button, named by its title and described by its description', async () => {
    await open(<NewDeal />)
    const dialog = screen.getByRole('dialog', { name: 'New deal' })
    expect(dialog).toHaveAccessibleDescription('Add a deal to the pipeline.')
  })

  it('closes from its Close button, from Cancel and with Escape', async () => {
    const user = await open(<NewDeal />)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New deal' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'New deal' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('can leave out the corner Close button, or put one in its footer', async () => {
    const user = await open(<NewDeal showCloseButton={false} footerClose />)
    const closes = screen.getAllByRole('button', { name: 'Close' })
    expect(closes).toHaveLength(1)
    expect(closes[0]).toHaveTextContent('Close')
    await user.click(closes[0])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
