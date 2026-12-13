import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../shared/components'

// Y4c: in-app pop-up for callback reminders. When a reminder arrives while the app is open,
// the service worker (public/sw.js) sends a message and this shows a big box on top of the
// screen with "Open customer". Works the same on every phone, whatever its notification settings.
// Used once in CallerLayout, so it shows on every caller page.

type Reminder = { title: string; body: string; url: string }

export function InAppReminder() {
  const [reminder, setReminder] = useState<Reminder | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    function onMessage(e: MessageEvent) {
      const d = e.data as { type?: string } & Partial<Reminder>
      if (d?.type !== 'recovery-dialer:reminder') return
      setReminder({ title: d.title ?? 'Callback due', body: d.body ?? '', url: d.url ?? '/caller' })
      try {
        navigator.vibrate?.([400, 200, 400]) // may be ignored by the phone; the box is what matters
      } catch {
        // ignore
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  if (!reminder) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-16" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-md space-y-3 rounded-2xl border-l-8 border-sky-600 bg-white p-5 shadow-2xl">
        <p className="text-lg font-bold text-sky-900">⏰ {reminder.title}</p>
        {reminder.body && <p className="text-base text-slate-700">{reminder.body.replace(/ Tap to open\.$/, '')}</p>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setReminder(null)}>
            Later
          </Button>
          <Button
            onClick={() => {
              const path = new URL(reminder.url, window.location.origin).pathname
              setReminder(null)
              navigate(path)
            }}
          >
            Open customer
          </Button>
        </div>
      </div>
    </div>
  )
}