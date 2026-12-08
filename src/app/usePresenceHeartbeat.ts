import { useEffect } from 'react'
import { supabase } from '../shared/lib/supabase'
import { useAuth } from '../shared/lib/authContext'

// Presence heartbeat (manual section 6, Y0d). Used once in CallerLayout.
// While the app is on screen, tell the database "this caller is here" once a minute,
// so the admin dashboard can show "Online now" / "Last seen …" (M4a, section 5.9).
// Pauses while the app is hidden (e.g. during a phone call), sends one at once when it
// comes back, stops on sign out, and never shows an error to the caller.

const INTERVAL_MS = 60_000

export function usePresenceHeartbeat() {
  const { session } = useAuth()
  const userId = session?.user.id

  useEffect(() => {
    if (!userId) return
    let stopped = false

    async function touch() {
      if (stopped || document.visibilityState !== 'visible') return
      try {
        const { error } = await supabase.rpc('touch_presence')
        if (error) console.warn('touch_presence failed:', error.message)
      } catch (e) {
        console.warn('touch_presence failed:', e)
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') void touch()
    }

    void touch()
    const timer = window.setInterval(() => void touch(), INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [userId])
}