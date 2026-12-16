import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, describe, expect, it, vi } from 'vitest'

// The pages have tests of their own. In their place is a stand-in that uses what every page needs
// from main: the router, loaded data, tooltips and messages.
vi.mock('./App', async () => {
  const { useQuery } = await import('@tanstack/react-query')
  const { useLocation } = await import('react-router')
  const { toast } = await import('sonner')
  const { Tooltip, TooltipContent, TooltipTrigger } = await import('@/components/ui/tooltip')
  return {
    default: function StandInApp() {
      const { pathname } = useLocation()
      const greeting = useQuery({ queryKey: ['greeting'], queryFn: async () => 'Data loaded' })
      return (
        <>
          <p>Page {pathname}</p>
          <p>{greeting.data}</p>
          <Tooltip>
            <TooltipTrigger onClick={() => toast('Deal saved')}>Save</TooltipTrigger>
            <TooltipContent>Save the deal</TooltipContent>
          </Tooltip>
        </>
      )
    },
  }
})

describe('main', () => {
  afterAll(() => document.getElementById('root')?.remove())

  it('starts the app in #root, with the router, data, tooltips and messages', async () => {
    const root = document.createElement('div')
    root.id = 'root'
    document.body.append(root)
    await act(() => import('./main'))
    expect(root).toHaveTextContent('Page /')
    expect(await screen.findByText('Data loaded')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Deal saved')).toBeInTheDocument()
  })
})
