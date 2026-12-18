import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { JORDAN, MAYA, SAM } from '@/test/render'
import { AddedBy } from './AddedBy'

// Times are in UTC; the tests run in Johannesburg, two hours ahead.
const ADDED = '2026-12-03T09:00:00Z'
const CHANGED = '2026-12-15T13:45:00Z'

describe('AddedBy (common.md, Who added and changed a record)', () => {
  it('says who added the record and on which day', () => {
    render(<AddedBy created_by={MAYA} updated_by={MAYA} created_at={ADDED} updated_at={ADDED} />)
    expect(screen.getByText(/^Added by/)).toHaveTextContent(/^Added by Maya Ortiz on 3 Dec 2026\.$/)
  })

  it('goes on to say who last changed it once it has been changed', () => {
    render(<AddedBy created_by={MAYA} updated_by={SAM} created_at={ADDED} updated_at={CHANGED} />)
    expect(screen.getByText(/^Added by/)).toHaveTextContent(
      'Added by Maya Ortiz on 3 Dec 2026. Last changed by Sam Patel on 15 Dec 2026.',
    )
  })

  it('shows a person with no name by their email address', () => {
    render(<AddedBy created_by={JORDAN} updated_by={JORDAN} created_at={ADDED} updated_at={CHANGED} />)
    expect(screen.getByText(/^Added by/)).toHaveTextContent(
      'Added by jordan@accountable.example on 3 Dec 2026. Last changed by jordan@accountable.example on 15 Dec 2026.',
    )
  })

  it('uses the day on this computer', () => {
    // 23:30 UTC on 2 Dec is 01:30 on 3 Dec in Johannesburg.
    render(
      <AddedBy
        created_by={MAYA}
        updated_by={MAYA}
        created_at="2026-12-02T23:30:00Z"
        updated_at="2026-12-02T23:30:00Z"
      />,
    )
    expect(screen.getByText(/^Added by/)).toHaveTextContent('on 3 Dec 2026.')
  })

  it('shows nothing for a record from before sign-in', () => {
    const { container } = render(
      <AddedBy created_by={null} updated_by={null} created_at={ADDED} updated_at={CHANGED} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
