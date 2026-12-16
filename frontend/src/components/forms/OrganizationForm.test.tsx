import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeOrganization, renderWithApp, testClient } from '@/test/render'
import { industriesInUse, OrganizationForm } from './OrganizationForm'

const withIndustry = (id: number, industry: string | null) => ({ ...makeOrganization(id, `Org ${id}`), industry })

describe('industriesInUse', () => {
  it('lists each industry once, A to Z, leaving out blanks', () => {
    const orgs = [withIndustry(1, 'Retail'), withIndustry(2, 'Logistics'), withIndustry(3, null), withIndustry(4, '  '), withIndustry(5, 'Retail')]
    expect(industriesInUse(orgs)).toEqual(['Logistics', 'Retail'])
  })

  it('counts spellings that differ only in case as one, keeping the most used', () => {
    const orgs = [withIndustry(1, 'Healthcare'), withIndustry(2, 'healthcare'), withIndustry(3, 'Healthcare'), withIndustry(4, ' Education ')]
    expect(industriesInUse(orgs)).toEqual(['Education', 'Healthcare'])
  })
})

describe('OrganizationForm', () => {
  it('the Industry field suggests the industries already in use (spec 2)', () => {
    const client = testClient({ organizations: [withIndustry(1, 'Manufacturing'), withIndustry(2, 'Logistics'), withIndustry(3, 'Logistics')] })
    renderWithApp(<OrganizationForm open onOpenChange={() => {}} />, client)
    const field = screen.getByLabelText('Industry') as HTMLInputElement
    expect(field.list).not.toBeNull()
    expect([...field.list!.options].map((option) => option.value)).toEqual(['Logistics', 'Manufacturing'])
  })
})
