import { Route, Routes } from 'react-router'
import { Layout } from '@/components/layout/Layout'
import { PageNotFound } from '@/components/layout/NotFound'
import { ContactPage } from '@/pages/ContactPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { ContactsPage } from '@/pages/ContactsPage'
import { DealPage } from '@/pages/DealPage'
import { DealsPage } from '@/pages/DealsPage'
import { OrganizationPage } from '@/pages/OrganizationPage'
import { OrganizationsPage } from '@/pages/OrganizationsPage'
import { PipelinePage } from '@/pages/PipelinePage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="deals/:id" element={<DealPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="*" element={<PageNotFound />} />
      </Route>
    </Routes>
  )
}
