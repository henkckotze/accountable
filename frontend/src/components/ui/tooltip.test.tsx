import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip'

function EditButton() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" aria-label="Edit">
            E
          </button>
        </TooltipTrigger>
        <TooltipContent>Edit deal</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}

describe('Tooltip', () => {
  it('appears while the pointer is over its button, and Escape hides it', async () => {
    const user = userEvent.setup()
    render(<EditButton />)
    await user.hover(screen.getByRole('button', { name: 'Edit' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Edit deal')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('appears when its button gets the keyboard focus', async () => {
    const user = userEvent.setup()
    render(<EditButton />)
    await user.tab()
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Edit deal')
  })
})
