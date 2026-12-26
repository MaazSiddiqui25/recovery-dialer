import { supabase } from './supabase'
import { APP_EVENTS_KEY, type AppEvent } from './requestErrors'

// M14 (Maaz, manual 5.16): the speed numbers and problems counted on the phone (recordAppEvent) are
// sent to the server (table app_events) as one insert every 60 s while the app is on screen, and when
// it goes to the background. Best effort: if sending fails they stay on the phone and go next time.

const EVERY_MS = 60_000
let sending = false

function readEvents(): AppEvent[] {
  try {
    return JSON.parse(localStorage.getItem(APP_EVENTS_KEY) ?? '[]') as AppEvent[]
  } catch {
    return []
  }
}

export async function sendAppEvents(): Promise<void> {
  if (sending) return
  const batch = readEvents()
  if (batch.length === 0) return
  sending = true
  try {
    const { error } = await supabase.from('app_events').insert(
      batch.map((e) => ({ kind: e.kind, ms: e.ms, detail: e.detail, happened_at: e.at })),
    )
    if (error) return
    // Remove what was sent; events added while sending stay for next time.
    const sentAt = new Set(batch.map((e) => `${e.at}|${e.kind}`))
    const rest = readEvents().filter((e) => !sentAt.has(`${e.at}|${e.kind}`))
    localStorage.setItem(APP_EVENTS_KEY, JSON.stringify(rest))
  } catch {
    // offline or storage blocked: try again later
  } finally {
    sending = false
  }
}

/** Starts sending while someone is logged in. Returns the stop function (for useEffect). */
export function startSendingAppEvents(): () => void {
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') void sendAppEvents()
  }, EVERY_MS)
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') void sendAppEvents()
  }
  document.addEventListener('visibilitychange', onVisibility)
  void sendAppEvents()
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
