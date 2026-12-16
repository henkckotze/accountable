// Renders a part of the app with the router, a query client already holding the given data, and
// tooltips, without asking the server for anything.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Contact, OrganizationListItem } from '@/lib/types'

export function testClient(data: { contacts?: Contact[]; organizations?: OrganizationListItem[] } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false }, mutations: { retry: false } },
  })
  if (data.contacts) client.setQueryData(['contacts'], data.contacts)
  if (data.organizations) client.setQueryData(['organizations'], data.organizations)
  return client
}

export function renderWithApp(ui: ReactNode, client = testClient(), address = '/') {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[address]} useTransitions={false}>
        <TooltipProvider>{ui}</TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const STAMP = '2026-01-01T09:00:00Z'

export function makeOrganization(id: number, name: string): OrganizationListItem {
  return {
    id,
    name,
    website: null,
    industry: 'Logistics',
    notes: null,
    created_at: STAMP,
    updated_at: STAMP,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
  }
}

export function makeContact(id: number, name: string, organization: { id: number; name: string } | null): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: null,
    organization_id: organization?.id ?? null,
    organization,
    status: 'lead',
    created_at: STAMP,
    updated_at: STAMP,
  }
}
