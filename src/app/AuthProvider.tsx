import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../shared/lib/supabase'
import { AuthContext, usernameToEmail, type Profile } from '../shared/lib/authContext'
import { clearPendingCall } from '../features/queue/pendingCall'
import { forgetReminders } from '../features/callbacks/push'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  // Watch login / logout.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      // A pending call belongs to one caller: forget it when they sign out (manual section 6).
      if (event === 'SIGNED_OUT') clearPendingCall()
      setSession(newSession)
      if (!newSession) {
        setProfile(null)
        setLoading(false)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // When a user is logged in, load their profiles row (role, active).
  const userId = session?.user.id
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    setLoading(true)
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) console.error('Profile load failed', error)
        setProfile(data ?? null)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  async function signIn(username: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(username),
      password,
    })
    return error ? 'Wrong username or password.' : null
  }

  async function signOut() {
    clearPendingCall()
        await forgetReminders() // Y4a: this phone stops getting this caller's callback reminders
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}