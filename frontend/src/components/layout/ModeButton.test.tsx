import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { MODE_KEY } from '@/lib/mode'
import { renderWithApp } from '@/test/render'
import { ModeButton } from './ModeButton'

const root = document.documentElement

beforeEach(() => {
  localStorage.clear()
  root.className = ''
})

it('in light mode it offers dark mode, and its tooltip says the same', async () => {
  const user = userEvent.setup()
  renderWithApp(<ModeButton />)
  await user.hover(screen.getByRole('button', { name: 'Switch to dark mode' }))
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Switch to dark mode')
})

it('a click puts the page in dark mode and offers light mode; a second click switches back', async () => {
  const user = userEvent.setup()
  renderWithApp(<ModeButton />)

  await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
  expect(root).toHaveClass('dark')
  expect(localStorage.getItem(MODE_KEY)).toBe('dark')

  await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
  expect(root).not.toHaveClass('dark')
  expect(localStorage.getItem(MODE_KEY)).toBe('light')
  expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument()
})

it('starts as "Switch to light mode" when the page opens in dark mode', () => {
  root.classList.add('dark')
  renderWithApp(<ModeButton />)
  expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
})
