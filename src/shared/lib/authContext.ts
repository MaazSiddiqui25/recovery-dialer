import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Tables } from '../../types/database'

export type Profile = Tables<'profiles'>

export type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  /** M13: the profile couldn't be loaded (time-out / no internet), so show Retry, not "No access". */
  profileError: string | null
  retryProfile: () => void
  signIn: (username: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

/** M13: set when the login expired by itself; the login page shows "Your login expired…" once. */
export const LOGIN_EXPIRED_KEY = 'recovery-dialer:login-expired'

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

// Manual 5.4: callers type a username; Supabase needs an email.
export function usernameToEmail(username: string) {
  return `${username.trim().toLowerCase()}@recovery.local`
}
