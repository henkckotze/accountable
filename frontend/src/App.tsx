import { Route, Routes } from 'react-router'
import { AdminOnly } from '@/components/auth/AdminOnly'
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
import { UsersPage } from '@/pages/UsersPage'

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
        <Route
          path="admin/users"
          element={
            <AdminOnly>
              <UsersPage />
            </AdminOnly>
          }
        />
        <Route path="*" element={<PageNotFound />} />
      </Route>
    </Routes>
  )
}
