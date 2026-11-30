import { Outlet } from 'react-router'
import { useAuth } from '../../shared/lib/authContext'
import { Button } from '../../shared/components'

export function AdminLayout() {
  const { profile, signOut } = useAuth()
  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-slate-800 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-lg font-bold">Recovery Dialer · Admin</p>
            <p className="text-xs text-slate-300">{profile?.full_name ?? profile?.username}</p>
          </div>
          <Button variant="ghost" className="text-white hover:bg-slate-700" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  )
}