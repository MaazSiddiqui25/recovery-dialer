import { Button } from './Button'
import { SLOW_MESSAGE } from '../lib/requestErrors'
import { supabase } from '../lib/supabase'

/**
 * M13 (Maaz, manual 5.16): shown instead of an endless spinner when a load fails or takes too long.
 * Retry first makes sure the login is fresh (renews it if needed), then runs the load again.
 */
export function RetryBox({
  message = SLOW_MESSAGE,
  title,
  onRetry,
  busy = false,
}: {
  message?: string
  title?: string
  onRetry: () => void
  busy?: boolean
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center">
      {title && <p className="font-semibold text-amber-900">{title}</p>}
      <p className="text-sm text-amber-900">{message}</p>
      <Button disabled={busy} onClick={() => void retryWithFreshLogin(onRetry)}>
        {busy ? 'Loading…' : 'Retry'}
      </Button>
    </div>
  )
}

/** Renew the login if needed (fails quietly), then retry. */
export async function retryWithFreshLogin(run: () => void) {
  try {
    await supabase.auth.getSession()
  } catch {
    // the retry itself will show the error again
  }
  run()
}
