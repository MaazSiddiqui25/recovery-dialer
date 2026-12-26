// M13 (Maaz, manual 5.16): requests never hang. Every request has a time limit (supabase.ts);
// these helpers recognise a time-out / lost connection, turn it into a plain message, and count it.

export const REQUEST_TIMEOUT_MS = 15_000
export const LONG_REQUEST_TIMEOUT_MS = 120_000 // big admin uploads (merge_upload, add_history_snapshot)

export const SLOW_MESSAGE = 'Taking too long. Check the internet and tap Retry.'
export const OFFLINE_MESSAGE = 'No internet connection. Connect and tap Retry.'
export const OFFLINE_SAVE_MESSAGE = 'No internet connection. What you entered is kept: connect and tap Save again.'
/** For Save buttons: what the caller typed stays in the form. */
export const SLOW_SAVE_MESSAGE = 'Taking too long. What you entered is kept: check the internet and tap Save again.'

/** Thrown by the fetch wrapper when a request takes longer than its limit. */
export class TimeoutError extends Error {
  constructor(path: string, ms: number) {
    super(`Request timed out after ${Math.round(ms / 1000)} s (${path})`)
    this.name = 'TimeoutError'
  }
}

/**
 * True for a time-out or a lost connection. Supabase turns a failed fetch into an error whose
 * message starts with the error's name, e.g. "TimeoutError: Request timed out…" or
 * "TypeError: Failed to fetch".
 */
export function isTimeout(e: unknown): boolean {
  const text = e instanceof Error ? `${e.name} ${e.message}` : typeof e === 'string' ? e : String((e as { message?: unknown })?.message ?? '')
  return /TimeoutError|timed out|Failed to fetch|NetworkError|Load failed|network request failed/i.test(text)
}

/** The message to show for an error: the plain "taking too long" line for time-outs. */
export function friendlyError(e: unknown, fallback: string, slow: string = SLOW_MESSAGE): string {
  if (isTimeout(e)) {
    // The phone knows it has no connection at all: say that, not "taking too long".
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return slow === SLOW_SAVE_MESSAGE ? OFFLINE_SAVE_MESSAGE : OFFLINE_MESSAGE
    }
    return slow
  }
  if (e instanceof Error && e.message) return e.message
  if (typeof e === 'string' && e) return e
  return fallback
}

// ---- App events (kept on the phone; M14 sends them to the server) ----

export type AppEventKind = 'queue_load' | 'card_load' | 'save' | 'timeout' | 'auth_expired' | 'unsent_retry'
export type AppEvent = { kind: AppEventKind; ms: number | null; detail: string | null; at: string }

export const APP_EVENTS_KEY = 'recovery-dialer:app-events'
const MAX_EVENTS = 300

export function recordAppEvent(kind: AppEventKind, detail: string | null = null, ms: number | null = null) {
  try {
    const list: AppEvent[] = JSON.parse(localStorage.getItem(APP_EVENTS_KEY) ?? '[]')
    list.push({ kind, ms, detail: detail ? detail.slice(0, 200) : null, at: new Date().toISOString() })
    localStorage.setItem(APP_EVENTS_KEY, JSON.stringify(list.slice(-MAX_EVENTS)))
  } catch {
    // storage full or blocked: counting is best effort
  }
}
