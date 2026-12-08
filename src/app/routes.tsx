import { createBrowserRouter, Navigate } from 'react-router'
import { LoginPage } from './LoginPage'
import { HomeRedirect, RequireRole } from './AuthGates'
import { CallerLayout } from './layouts/CallerLayout'
import { AdminLayout } from './layouts/AdminLayout'
import { Placeholder } from './Placeholder'
import { UploadPage } from '../features/upload/UploadPage'
import { AssignPage } from '../features/assignment/AssignPage'
import { QueuePage } from '../features/queue/QueuePage'
import { AccountPage } from '../features/queue/AccountPage'
import { RepoPage } from '../features/repo/RepoPage'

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
      { index: true, element: <Placeholder title="Admin home" message="Upload, assignment and stats come in M1–M4." /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
])