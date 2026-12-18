import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from './LoginPage'
import { HomeRedirect, RequireRole } from './AuthGates'
import { CallerLayout } from './layouts/CallerLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { UploadPage } from '../features/upload/UploadPage'
import { AssignPage } from '../features/assignment/AssignPage'
import { AdminHomePage } from '../features/stats/AdminHomePage'
import { QueuePage } from '../features/queue/QueuePage'
import { AccountPage } from '../features/queue/AccountPage'
import { RepoPage } from '../features/repo/RepoPage'
import { CallsExportPage } from '../features/stats/CallsExportPage'
import { StatsPage } from '../features/stats/StatsPage'
import { CustomerPage } from '../features/customers/CustomerPage'
import { TemplatesPage } from '../features/contacts/TemplatesPage'
import { ChecksPage } from '../features/checks/ChecksPage'
import { CustomerListPage } from '../features/customers/CustomerListPage'

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/', element: <HomeRedirect /> },
  {
    path: '/caller',
    element: (
      <RequireRole role="caller">
        <CallerLayout />
      </RequireRole>
    ),
    children: [
      // ---- Caller routes (Yousuf) ----
        { index: true, element: <QueuePage /> },
        { path: 'account/:accountNo', element: <AccountPage /> },
    ],
  },
  {
    path: '/admin',
    element: (
      <RequireRole role="admin">
        <AdminLayout />
      </RequireRole>
    ),
    children: [
      // ---- Admin routes (Maaz) ----
            { path: 'repo', element: <RepoPage /> },
      { path: 'upload', element: <UploadPage /> },
      { path: 'assign', element: <AssignPage /> },
      { path: 'reports', element: <CallsExportPage /> },
      { path: 'stats', element: <StatsPage /> },
      { path: 'customers/:accountNo', element: <CustomerPage /> },
      { path: 'checks', element: <ChecksPage /> },
      { path: 'customer-list', element: <CustomerListPage /> },
      { index: true, element: <AdminHomePage /> },
            // ---- Admin routes (Yousuf) ----
      { path: 'templates', element: <TemplatesPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])