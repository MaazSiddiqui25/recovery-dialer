import { Link,Outlet } from 'react-router'
import { useAuth } from '../../shared/lib/authContext'
import { Button } from '../../shared/components'
import { usePresenceHeartbeat } from '../usePresenceHeartbeat'
import { InAppReminder } from '../../features/callbacks/InAppReminder'

export function CallerLayout() {
  usePresenceHeartbeat()
  const { profile, signOut } = useAuth()
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-10 bg-emerald-700 text-white">
        <div className="mx-auto flex max-w-md items-center justify-between px-4 py-3">
          <div>
            <Link to="/caller" className="text-lg font-bold">Recovery Dialer</Link>
            <p className="text-xs text-emerald-100">{profile?.full_name ?? profile?.username}</p>
          </div>
          <Button variant="ghost" className="text-white hover:bg-emerald-800" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-md p-4">
        <Outlet />
      </main>
      <InAppReminder />
    </div>
  )
}