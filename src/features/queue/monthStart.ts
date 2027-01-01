import { useEffect, useState } from 'react'
import { supabase } from '../../shared/lib/supabase'
import { karachiToday } from '../../shared/lib/dueDates'

// M17: the accounts that were unpaid when this month began (database function month_start_unpaid),
// kept on the phone for the month so the progress shows at once and works without internet.
// The key starts with the queue cache's prefix, so a normal sign-out deletes it too.

const keyOf = (userId: string) => `recovery-dialer:queue-cache:${userId}:month-start`

function read(userId: string, month: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(keyOf(userId)) ?? 'null') as { month: string; list: string[] } | null
    return data && data.month === month && Array.isArray(data.list) ? data.list : []
  } catch {
    return []
  }
}

/** `refreshKey` changes whenever the queue is loaded again. */
export function useMonthStart(userId: string | null, refreshKey: string | null): string[] {
  const month = karachiToday().slice(0, 7)
  const [list, setList] = useState<string[]>(() => (userId ? read(userId, month) : []))

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase.rpc('month_start_unpaid')
      if (cancelled || error || !Array.isArray(data)) return // keep the saved list
      const fresh = data as string[]
      setList(fresh)
      try {
        localStorage.setItem(keyOf(userId), JSON.stringify({ month, list: fresh }))
      } catch {
        // storage full or blocked: fetched again next time
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userId, month, refreshKey])

  return list
}
