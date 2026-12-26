import { createClient } from '@supabase/supabase-js'
import { LONG_REQUEST_TIMEOUT_MS, REQUEST_TIMEOUT_MS, TimeoutError, recordAppEvent } from './requestErrors'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !key) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env and fill it in.'
  )
}

/**
 * M13 (Maaz, manual 5.16): no request may hang. Every request (database, functions and the login
 * renewal itself) is aborted after 15 s, big admin uploads after 120 s. A request that hung used to
 * keep the login lock busy, so every later request waited too ("the queue spins forever").
 */
const LONG = ['/rpc/merge_upload', '/rpc/add_history_snapshot']

const fetchWithTimeout: typeof fetch = (input, init) => {
  const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const path = href.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
  const limit = LONG.some((p) => path.endsWith(p)) ? LONG_REQUEST_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, limit)
  // Keep any abort signal the library passed in (e.g. a cancelled request).
  const outer = init?.signal
  if (outer) {
    if (outer.aborted) controller.abort()
    else outer.addEventListener('abort', () => controller.abort(), { once: true })
  }
  return fetch(input, { ...init, signal: controller.signal })
    .catch((e: unknown) => {
      if (timedOut) {
        recordAppEvent('timeout', path)
        throw new TimeoutError(path, limit)
      }
      throw e
    })
    .finally(() => clearTimeout(timer))
}

// The login keeps the library's standard lock (one renewal at a time, also across tabs and the
// installed app). Never replace it with a "no-op" lock: that brings back two renewals racing.
export const supabase = createClient(url, key, {
  global: { fetch: fetchWithTimeout },
  auth: { persistSession: true, autoRefreshToken: true },
})
