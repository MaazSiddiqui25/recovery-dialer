import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../shared/lib/authContext'
import { Button, Card, Spinner } from '../shared/components'
import { RetryBox } from '../shared/components/RetryBox'

/** M13: the account couldn't be loaded in time; Retry instead of "No access". */
function ProfileRetry() {
  const { profileError, retryProfile, signOut } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm space-y-3">
        <RetryBox title="Couldn't open your account" message={profileError ?? undefined} onRetry={retryProfile} />
        <Button variant="secondary" fullWidth onClick={signOut}>Sign out</Button>
      </div>
    </div>
  )
}

export function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 text-emerald-600">
      <Spinner className="h-10 w-10" />
    </div>
  )
}

export function NoAccess() {
  const { signOut } = useAuth()
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <Card className="w-full max-w-sm space-y-4 text-center">
        <p className="text-lg font-semibold text-slate-800">No access</p>
        <p className="text-sm text-slate-500">
          Your account isn't set up or has been deactivated. Ask the admin.
        </p>
        <Button variant="secondary" fullWidth onClick={signOut}>Sign out</Button>
      </Card>
    </div>
  )
}

// "/" → send each user to their own home.
export function HomeRedirect() {
  const { session, profile, loading, profileError } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace />
  if (!profile && profileError) return <ProfileRetry />
  if (!profile || !profile.active) return <NoAccess />
  return <Navigate to={profile.role === 'admin' ? '/admin' : '/caller'} replace />
}

// Wrap a section so only one role can open it.
export function RequireRole({ role, children }: { role: 'admin' | 'caller'; children: ReactNode }) {
  const { session, profile, loading, profileError } = useAuth()
  if (loading) return <FullScreenSpinner />
  if (!session) return <Navigate to="/login" replace />
  if (!profile && profileError) return <ProfileRetry />
  if (!profile || !profile.active) return <NoAccess />
  if (profile.role !== role) return <Navigate to="/" replace />
  return <>{children}</>
}