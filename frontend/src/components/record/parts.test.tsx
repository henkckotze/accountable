import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Figure, Figures, MiniTable, Panel, RecordHeader, RecordLayout } from './parts'

describe('record page parts', () => {
  it('the layout puts the timeline column beside the main column', () => {
    render(<RecordLayout main={<p>Deals</p>} aside={<p>Timeline</p>} />)
    expect(screen.getByText('Deals')).toBeInTheDocument()
    expect(within(screen.getByRole('complementary')).getByText('Timeline')).toBeInTheDocument()
  })

  it('the layout has no side column when there is nothing for it', () => {
    render(<RecordLayout main={<p>Deals</p>} />)
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it('a panel is a region named by its heading, with its count and action', () => {
    render(
      <Panel title="Contacts" count={4} labelledBy="contacts-heading" action={<button>Add contact</button>}>
        <p>Sarah Chen</p>
      </Panel>,
    )
    const panel = screen.getByRole('region', { name: 'Contacts 4' })
    expect(within(panel).getByRole('heading', { level: 2, name: 'Contacts 4' })).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Add contact' })).toBeInTheDocument()
    expect(within(panel).getByText('Sarah Chen')).toBeInTheDocument()
  })

  it('a panel with only a title has no count, and one with neither title nor action has no heading', () => {
    render(
      <>
        <Panel title="Notes" labelledBy="notes-heading">
          <p>Prefers email</p>
        </Panel>
        <Panel>
          <p>Open value</p>
        </Panel>
      </>,
    )
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Notes'])
  })

  it('figures pair each label with its amount', () => {
    render(
      <Figures>
        <Figure label="Open value">$64,000</Figure>
        <Figure label="Expected revenue">$48,000</Figure>
      </Figures>,
    )
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['Open value', 'Expected revenue'])
    expect(screen.getAllByRole('definition').map((amount) => amount.textContent)).toEqual(['$64,000', '$48,000'])
  })

  it('the header shows the name as the page heading, with its badges, details and actions', () => {
    render(
      <RecordHeader
        title="Sarah Chen"
        badges={<span>Customer</span>}
        details={<span>Operations lead</span>}
        actions={<button>Edit</button>}
      >
        <p>Open value</p>
      </RecordHeader>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Sarah Chen' })).toBeInTheDocument()
    expect(screen.getByText('Customer')).toBeInTheDocument()
    expect(screen.getByText('Operations lead')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByText('Open value')).toBeInTheDocument()
  })

  it('the header leaves out details it has none of', () => {
    render(<RecordHeader title="Brightline Logistics" actions={<button>Edit</button>} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Brightline Logistics' })).toBeInTheDocument()
  })

  it('a mini table heads each column, including an unnamed one for actions', () => {
    render(
      <MiniTable head={['Name', 'Status', '']}>
        <tr>
          <td>Sarah Chen</td>
          <td>Customer</td>
          <td>
            <button>Remove</button>
          </td>
        </tr>
      </MiniTable>,
    )
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Name', 'Status', ''])
    expect(screen.getByRole('cell', { name: 'Sarah Chen' })).toBeInTheDocument()
  })
})
