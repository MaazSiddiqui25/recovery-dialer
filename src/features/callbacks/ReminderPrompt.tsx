import { useEffect, useState } from 'react'
import { Button, Card } from '../../shared/components'
import { enableReminders, permission, refreshReminders } from './push'

// Y4a: a small card at the top of the queue asking the caller to turn on callback reminders.
// Hidden when reminders are already on, when the phone can't do them, or after "Not now"
// (remembered per caller on this phone).

const DISMISS_KEY = 'recovery-dialer:reminders-dismissed:'

export function ReminderPrompt({ userId }: { userId: string }) {
  const [state, setState] = useState<NotificationPermission | 'unsupported'>(() => permission())
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY + userId) === '1'
    } catch {
      return false
    }
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Already allowed: quietly make sure this phone is saved for this caller.
  useEffect(() => {
    if (state === 'granted') void refreshReminders()
  }, [state, userId])

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY + userId, '1')
    } catch {
      // storage blocked: the card just comes back next time
    }
    setDismissed(true)
  }

  async function turnOn() {
    setBusy(true)
    setError(null)
    try {
      const result = await enableReminders()
      setState(result === 'on' ? 'granted' : result === 'denied' ? permission() : 'unsupported')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn on reminders.')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'unsupported' || state === 'granted' || dismissed) return null

  if (state === 'denied') {
    return (
      <Card className="space-y-2 text-sm">
        <p className="text-slate-700">
          Callback reminders are blocked on this phone. To turn them on: Chrome ⋮ → Settings → Site settings →
          Notifications → allow this site.
        </p>
        <button type="button" className="text-xs font-medium text-slate-500 underline" onClick={dismiss}>
          Hide this
        </button>
      </Card>
    )
  }

  return (
    <Card className="space-y-2 border-l-4 border-emerald-600">
      <p className="font-semibold text-slate-800">Get a reminder when a callback is due</p>
      <p className="text-sm text-slate-600">
        When a customer's promised time comes, this phone shows a notification. Tap it to open the customer.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={dismiss}>
          Not now
        </Button>
        <Button loading={busy} onClick={() => void turnOn()}>
          Turn on
        </Button>
      </div>
    </Card>
  )
}