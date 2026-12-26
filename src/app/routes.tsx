import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from './LoginPage'
import { HomeRedirect, RequireRole } from './AuthGates'
import { CallerLayout } from './layouts/CallerLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { lazy, Suspense, type ComponentType } from 'react'
import { Spinner } from '../shared/components'
import { QueuePage } from '../features/queue/QueuePage'
import { AccountPage } from '../features/queue/AccountPage'

// M15 (Maaz, manual 5.16): admin pages are downloaded only when an admin opens them, so callers'
// phones never download the dashboard, Stats, Upload (with its Excel library) and the rest.
// Caller pages stay in the main file so they open at once.
function adminPage(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(load)
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12 text-slate-500">
          <Spinner className="h-8 w-8" />
        </div>
      }
    >
      <Page />
    </Suspense>
  )
}

const UploadPage = () => import('../features/upload/UploadPage').then((m) => ({ default: m.UploadPage }))
const AssignPage = () => import('../features/assignment/AssignPage').then((m) => ({ default: m.AssignPage }))
const AdminHomePage = () => import('../features/stats/AdminHomePage').then((m) => ({ default: m.AdminHomePage }))
const RepoPage = () => import('../features/repo/RepoPage').then((m) => ({ default: m.RepoPage }))
const CallsExportPage = () => import('../features/stats/CallsExportPage').then((m) => ({ default: m.CallsExportPage }))
const StatsPage = () => import('../features/stats/StatsPage').then((m) => ({ default: m.StatsPage }))
const CustomerPage = () => import('../features/customers/CustomerPage').then((m) => ({ default: m.CustomerPage }))
const TemplatesPage = () => import('../features/contacts/TemplatesPage').then((m) => ({ default: m.TemplatesPage }))
const ChecksPage = () => import('../features/checks/ChecksPage').then((m) => ({ default: m.ChecksPage }))
const CustomerListPage = () => import('../features/customers/CustomerListPage').then((m) => ({ default: m.CustomerListPage }))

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
            { path: 'repo', element: adminPage(RepoPage) },
      { path: 'upload', element: adminPage(UploadPage) },
      { path: 'assign', element: adminPage(AssignPage) },
      { path: 'reports', element: adminPage(CallsExportPage) },
      { path: 'stats', element: adminPage(StatsPage) },
      { path: 'customers/:accountNo', element: adminPage(CustomerPage) },
      { path: 'checks', element: adminPage(ChecksPage) },
      { path: 'customer-list', element: adminPage(CustomerListPage) },
      { index: true, element: adminPage(AdminHomePage) },
            // ---- Admin routes (Yousuf) ----
      { path: 'templates', element: adminPage(TemplatesPage) },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])