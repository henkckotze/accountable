import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '@/lib/auth'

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

function makeRoot() {
  document.getElementById('root')?.remove()
  const root = document.createElement('div')
  root.id = 'root'
  document.body.append(root)
  return root
}

describe('main', () => {
  afterAll(() => document.getElementById('root')?.remove())

  it('starts the app in #root, signed in, with the router, data, tooltips and messages', async () => {
    const root = makeRoot()
    await act(() => import('./main'))
    expect(root).toHaveTextContent('Page /')
    expect(await screen.findByText('Data loaded')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Deal saved')).toBeInTheDocument()
  })

  it('shows the sign-in screen in place of the app without a session', async () => {
    localStorage.removeItem(STORAGE_KEY)
    vi.resetModules()
    const root = makeRoot()
    await act(() => import('./main'))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(root).not.toHaveTextContent('Page /')
  })
})
