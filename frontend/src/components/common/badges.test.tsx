import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LateLabel, RoleBadge, StageBadge, StageDot, StatusBadge } from './badges'

describe('badges (spec 6)', () => {
  it("a stage badge shows the stage's name", () => {
    render(<StageBadge stage="negotiation" />)
    expect(screen.getByText('Negotiation')).toBeInTheDocument()
  })

  it("a status badge shows the contact's status", () => {
    render(<StatusBadge status="customer" />)
    expect(screen.getByText('Customer')).toBeInTheDocument()
  })

  it.each([
    ['admin', 'Admin'],
    ['read_write', 'Read and write'],
    ['read_only', 'Read only'],
  ] as const)("a role badge shows the role's name: %s is %s", (role, name) => {
    render(<RoleBadge role={role} />)
    expect(screen.getByText(name)).toBeInTheDocument()
  })

  it('a stage dot is only decoration, hidden from screen readers', () => {
    const { container } = render(<StageDot stage="won" />)
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true')
  })

  it('the late label says Late, or the word it is given, such as Overdue', () => {
    render(
      <>
        <LateLabel />
        <LateLabel>Overdue</LateLabel>
      </>,
    )
    expect(screen.getByText('Late')).toBeInTheDocument()
    expect(screen.getByText('Overdue')).toBeInTheDocument()
  })
})
