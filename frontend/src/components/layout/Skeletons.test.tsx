import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BoardSkeleton, DashboardSkeleton, HeaderSkeleton, RecordSkeleton, TableSkeleton } from './Skeletons'

describe('Skeletons (spec 5.10)', () => {
  it.each([
    ['table', <TableSkeleton key="table" />],
    ['record', <RecordSkeleton key="record" />],
    ['dashboard', <DashboardSkeleton key="dashboard" />],
    ['board', <BoardSkeleton key="board" />],
  ])('the %s placeholder tells screen readers it is loading', (_name, skeleton) => {
    render(skeleton)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
  })

  it('the header placeholder is hidden from screen readers', () => {
    const { container } = render(<HeaderSkeleton />)
    expect(container).not.toBeEmptyDOMElement()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(container.textContent).toBe('')
  })
})
