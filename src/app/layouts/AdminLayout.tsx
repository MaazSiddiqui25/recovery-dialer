import { NavLink, Outlet } from 'react-router'
import { useAuth } from '../../shared/lib/authContext'
import { Button } from '../../shared/components'
import { adminNav } from '../navLinks'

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
                <nav className="border-t border-slate-700">
          <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2">
            {adminNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${
                    isActive ? 'border-white text-white' : 'border-transparent text-slate-300 hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl p-4">
        <Outlet />
      </main>
    </div>
  )
}