import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { LOGIN_EXPIRED_KEY, useAuth } from '../shared/lib/authContext'
import { Button } from '../shared/components'

// Login screen: forest-green top with logo and title, white sign-in sheet, credits footer.

const inputClass =
    'mt-1.5 block min-h-12 w-full rounded-xl border-0 bg-slate-100 px-3.5 text-base text-slate-800 placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none'

export function LoginPage() {
    const { session, signIn } = useAuth()
    const navigate = useNavigate()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [busy, setBusy] = useState(false)
    // M13: the login expired by itself (renewal refused) -> say so instead of a silent login page.
    const [expired] = useState(() => {
        try {
            return sessionStorage.getItem(LOGIN_EXPIRED_KEY) === '1'
        } catch {
            return false
        }
    })

    if (session) return <Navigate to="/" replace />

    async function handleSubmit(e: FormEvent) {
        e.preventDefault()
        setBusy(true)
        setError(null)
        const err = await signIn(username, password)
        setBusy(false)
        if (err) setError(err)
        else navigate('/', { replace: true })
    }

    return (
        <div className="flex min-h-dvh flex-col bg-emerald-700">
            <header className="flex shrink-0 flex-col items-center px-6 pt-[clamp(1rem,7dvh,4rem)] pb-[clamp(0.75rem,5dvh,3.5rem)] text-center text-white">
                <img src="/icon-192.png" alt="" className="h-[clamp(2.75rem,7dvh,3.5rem)] w-[clamp(2.75rem,7dvh,3.5rem)] rounded-2xl ring-1 ring-white/20" />
                <h1 className="mt-[clamp(0.5rem,2dvh,1.25rem)] text-[clamp(1.75rem,4.5dvh,2.25rem)] leading-tight">Recovery Dialer</h1>
                <p className="mt-1 text-sm text-emerald-200">Qist Bazaar · Recovery team</p>
            </header>

            <div className="flex flex-1 flex-col rounded-t-[2rem] bg-white">
                <main className="mx-auto w-full max-w-sm flex-1 px-6 pt-[clamp(1.25rem,4dvh,2.5rem)] pb-6">
                    <form onSubmit={handleSubmit} className="space-y-[clamp(0.75rem,2.2dvh,1.25rem)]">
                        <div>
                            <h2 className="text-xl font-semibold text-slate-900">Log in</h2>
                            <p className="mt-1 text-sm text-slate-500 [@media(max-height:600px)]:hidden">Use the username and password from your manager.</p>
                        </div>
                        <label className="block">
                            <span className="text-sm font-medium text-slate-700">Username</span>
                            <input
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                autoCapitalize="none"
                                autoCorrect="off"
                                autoComplete="username"
                                required
                                className={inputClass}
                            />
                        </label>
                        <label className="block">
                            <span className="text-sm font-medium text-slate-700">Password</span>
                            <div className="relative">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="current-password"
                                    required
                                    className={`${inputClass} pr-16`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((s) => !s)}
                                    className="absolute inset-y-0 right-0 mt-1.5 px-3.5 text-sm font-medium text-emerald-600"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    {showPassword ? 'Hide' : 'Show'}
                                </button>
                            </div>
                        </label>
                        {expired && !error && (
                            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Your login expired. Please sign in again.</p>
                        )}
                        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                        <Button type="submit" fullWidth loading={busy} className="tracking-wide">
                            Log in
                        </Button>
                    </form>
                </main>

                <footer className="shrink-0 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-slate-500">
                    <p className="flex items-center justify-center gap-1.5">
                        <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5 text-sky-500" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="16 18 22 12 16 6" />
                            <polyline points="8 6 2 12 8 18" />
                        </svg>
                        <span>
                            Designed &amp; developed by <span className="font-medium text-slate-700">M. Maaz Siddiqui, </span> 
                            <span className="font-medium text-slate-700">Yousuf Tahir</span><br/> &amp;{' '}
                            <span className="font-medium text-slate-700">Ali Waqar</span>
                        </span>
                    </p>
                    <p className="mt-1 text-slate-400 [@media(max-height:600px)]:hidden">© {new Date().getFullYear()} · All rights reserved</p>
                </footer>
            </div>
        </div>
    )
}