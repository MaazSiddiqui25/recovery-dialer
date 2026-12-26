import { Link, Outlet } from 'react-router'
import { useAuth } from '../../shared/lib/authContext'
import { usePresenceHeartbeat } from '../usePresenceHeartbeat'
import { InAppReminder } from '../../features/callbacks/InAppReminder'
import { unsentCalls } from '../../features/outcomes/unsentCalls'

// Caller pages: forest-green header (logo, title, caller's initials, sign out), page, credits footer.

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

export function CallerLayout() {
  usePresenceHeartbeat()
  const { profile, session, signOut } = useAuth()
  const name = profile?.full_name ?? profile?.username ?? ''
  // M14b: results still on the phone are kept for this caller's next login, but ask first.
  function askSignOut() {
    const waiting = unsentCalls(session?.user.id).filter((c) => !c.refused).length
    if (waiting > 0) {
      const what = waiting === 1 ? '1 result is' : `${waiting} results are`
      if (!window.confirm(`${what} not sent yet. They will be sent the next time you log in. Sign out anyway?`)) return
    }
    void signOut()
  }
  return (
    <div className="flex min-h-dvh flex-col bg-slate-100">
      <header className="sticky top-0 z-20 bg-emerald-700 text-white">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-3 md:max-w-5xl md:px-6">
          <Link to="/caller" className="flex min-w-0 items-center gap-2.5">
            <img src="/icon-192.png" alt="" className="h-8 w-8 shrink-0 rounded-lg ring-1 ring-white/20" />
            <span className="truncate font-serif text-xl leading-none">Recovery Dialer</span>
          </Link>
          <div className="flex shrink-0 items-center gap-1">
            <span
              title={name}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-sm font-semibold text-white"
            >
              {initials(name)}
            </span>
            <button
              type="button"
              onClick={askSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-10 w-10 items-center justify-center rounded-full text-emerald-100 hover:bg-white/10 active:bg-white/20"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-6 md:max-w-5xl md:px-6 md:pb-10">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-slate-500">
        <p className="flex items-center justify-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-sky-500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="16 18 22 12 16 6" />
            <polyline points="8 6 2 12 8 18" />
          </svg>
          <span>
            Designed &amp; developed by <span className="font-medium text-slate-700">M. Maaz Siddiqui, </span> 
            <span className="font-medium text-slate-700">Yousuf Tahir</span> <br/>  &amp;{' '}
            <span className="font-medium text-slate-700">Ali Waqar</span>
          </span>
        </p>
        <p className="mt-1 text-slate-400">© {new Date().getFullYear()} · Qist Bazaar Recovery</p>
      </footer>

      <InAppReminder />
    </div>
  )
}