import { useState } from 'react'

// Y2c: "Remind me to call back" (agreed 2026-12-13). Optional reminder on any call result
// (e.g. No answer + 10 min). Saved as calls.callback_at; the Callbacks tab and the phone
// notification (send-callback-push) use it. Used by the customer and the guarantor result panels.

export type CallbackChoice = { kind: 'none' } | { kind: 'minutes'; minutes: number } | { kind: 'tomorrow' } | { kind: 'custom'; local: string }

const QUICK: { label: string; minutes: number }[] = [
  { label: '10 min', minutes: 10 },
  { label: '30 min', minutes: 30 },
  { label: '1 hour', minutes: 60 },
  { label: '3 hours', minutes: 180 },
]

function inOneHourLocal() {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

/**
 * The reminder as an ISO time, worked out when the result is saved (so "10 min" means 10 minutes
 * after Save). Returns null for no reminder, or an error message for a custom time in the past.
 */
export function callbackTime(choice: CallbackChoice): { at: string | null; error?: string } {
  if (choice.kind === 'none') return { at: null }
  if (choice.kind === 'minutes') return { at: new Date(Date.now() + choice.minutes * 60 * 1000).toISOString() }
  if (choice.kind === 'tomorrow') {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    d.setHours(12, 0, 0, 0)
    return { at: d.toISOString() }
  }
  const d = new Date(choice.local)
  if (Number.isNaN(d.getTime())) return { at: null, error: 'Pick the time to call back.' }
  if (d.getTime() <= Date.now()) return { at: null, error: 'The call-back time must be later than now.' }
  return { at: d.toISOString() }
}

export function CallbackPicker({ value, onChange }: { value: CallbackChoice; onChange: (c: CallbackChoice) => void }) {
  const [customLocal, setCustomLocal] = useState(inOneHourLocal)

  const chip = (active: boolean) =>
    `min-h-10 rounded-lg border px-2 text-sm font-semibold ${
      active ? 'border-sky-700 bg-sky-700 text-white' : 'border-slate-300 bg-white text-slate-700'
    }`

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700">⏰ Remind me to call back (optional)</p>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" className={chip(value.kind === 'none')} onClick={() => onChange({ kind: 'none' })}>
          No reminder
        </button>
        {QUICK.map((q) => (
          <button
            key={q.minutes}
            type="button"
            className={chip(value.kind === 'minutes' && value.minutes === q.minutes)}
            onClick={() => onChange({ kind: 'minutes', minutes: q.minutes })}
          >
            {q.label}
          </button>
        ))}
        <button type="button" className={chip(value.kind === 'tomorrow')} onClick={() => onChange({ kind: 'tomorrow' })}>
          Tomorrow 12:00
        </button>
        <button
          type="button"
          className={`col-span-3 ${chip(value.kind === 'custom')}`}
          onClick={() => onChange({ kind: 'custom', local: customLocal })}
        >
          Pick a time…
        </button>
      </div>
      {value.kind === 'custom' && (
        <input
          type="datetime-local"
          value={value.local}
          onChange={(e) => {
            setCustomLocal(e.target.value)
            onChange({ kind: 'custom', local: e.target.value })
          }}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
      )}
    </div>
  )
}