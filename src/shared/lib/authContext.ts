import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Tables } from '../../types/database'

export type Profile = Tables<'profiles'>

export type AuthState = {
  session: Session | null
  profile: Profile | null
  loading: boolean
  signIn: (username: string, password: string) => Promise<string | null>
  signOut: () => Promise<void>
}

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
