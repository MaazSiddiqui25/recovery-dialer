import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../shared/lib/supabase'
import { AuthContext, LOGIN_EXPIRED_KEY, usernameToEmail, type Profile } from '../shared/lib/authContext'
import { friendlyError, isTimeout, recordAppEvent } from '../shared/lib/requestErrors'
import { clearPendingCall } from '../features/queue/pendingCall'
import { forgetQueueCaches } from '../features/queue/queueCache'
import { forgetCards } from '../features/queue/cardApi'
import { startSendingAppEvents } from '../shared/lib/sendAppEvents'
import { startSendingUnsent } from '../features/outcomes/unsentCalls'
import { forgetReminders } from '../features/callbacks/push'

// M13 (Maaz, manual 5.16):
// - A login that expires by itself (renewal refused) signs out on this phone only, shows
//   "Your login expired. Please sign in again." and KEEPS the pending call, so the caller still
//   sees "Call not logged yet" after signing in again. A normal sign-out still clears it (Y1b-fix).
// - Signing out ends the login on THIS phone only (scope 'local'). The default ended it on every
//   device, which made the caller's other phone / tab fail its next renewal ("Refresh Token Not Found").
// - Renewal while hidden / on return to the screen is handled by the library itself
//   (autoRefreshToken pauses when the page is hidden and renews when it's shown again).
// - If the profile can't be loaded (time-out), show Retry instead of "No access".

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileTry, setProfileTry] = useState(0)
  const [loading, setLoading] = useState(true)
  const signingOut = useRef(false) // true while the user's own sign-out runs
  const hadSession = useRef(false)

  // Watch login / logout.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      hadSession.current = !!data.session
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'SIGNED_OUT') {
        if (signingOut.current) {
          // A pending call belongs to one caller: forget it when they sign out (manual section 6).
          clearPendingCall()
        } else if (hadSession.current) {
          // Not the user's doing: the login expired (renewal refused). Keep the pending call.
          try {
            sessionStorage.setItem(LOGIN_EXPIRED_KEY, '1')
          } catch {
            // ignore
          }
          recordAppEvent('auth_expired', 'renewal refused')
        }
      }
      hadSession.current = !!newSession
      setSession(newSession)
      if (!newSession) {
        setProfile(null)
        setProfileError(null)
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
    setProfileError(null)
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Profile load failed', error)
          // A time-out is not "no access": offer Retry (this was the old "No access" flash).
          if (isTimeout(error)) setProfileError(friendlyError(error, 'Could not load your account.'))
        }
        setProfile(data ?? null)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [userId, profileTry])

  const retryProfile = useCallback(() => setProfileTry((n) => n + 1), [])

  async function signIn(username: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(username),
      password,
    })
    if (!error) {
      try {
        sessionStorage.removeItem(LOGIN_EXPIRED_KEY)
      } catch {
        // ignore
      }
      return null
    }
    return isTimeout(error)
      ? navigator.onLine === false
        ? 'No internet connection. Connect and tap Log in again.'
        : "Couldn't reach the server. Check the internet and tap Log in again."
      : 'Wrong username or password.'
  }

  // M14: send the phone's speed numbers while someone is logged in.
  const loggedInId = session?.user.id ?? null
  useEffect(() => {
    if (!loggedInId) return
    const stopEvents = startSendingAppEvents()
    const stopUnsent = startSendingUnsent(loggedInId) // M14b: results saved while offline
    return () => {
      stopEvents()
      stopUnsent()
    }
  }, [loggedInId])

  async function signOut() {
    signingOut.current = true
    try {
      clearPendingCall()
      forgetQueueCaches() // M14: the saved queue is deleted on a normal sign-out
      forgetCards()
      await forgetReminders() // Y4a: this phone stops getting this caller's callback reminders
      await supabase.auth.signOut({ scope: 'local' }) // M13: this phone only
    } finally {
      signingOut.current = false
    }
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, profileError, retryProfile, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
