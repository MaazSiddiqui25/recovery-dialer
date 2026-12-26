import { useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { Button, Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { logCustomerCall, type CustomerOutcome } from './outcomesApi'
import { CallbackPicker, callbackTime, type CallbackChoice } from './CallbackPicker'

// Y2a: shown on the customer card after the caller tapped Call (manual section 3.2 / 9).
// Promised needs a date and time; Other needs a note; every other outcome has an optional note.
// Y2c: No answer / Blocked / Other can also get a "remind me to call back" time (promised already has its own).

const OPTIONS: { value: CustomerOutcome; label: string }[] = [
  { value: 'promised', label: 'Promised to pay' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'paid', label: 'Paid' },
  { value: 'other', label: 'Other' },
]

/** Tomorrow 12:00 on the phone's clock, in the format a datetime-local input wants. */
function tomorrowNoon() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(12, 0, 0, 0)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function OutcomePanel({
  accountNo,
  callerId,
  call,
  onSaved,
}: {
  accountNo: string
  callerId: string
  call: { phoneDialed: string; callStartedAt: string }
  onSaved: () => void
}) {
  const [outcome, setOutcome] = useState<CustomerOutcome | null>(null)
  const [promisedLocal, setPromisedLocal] = useState(tomorrowNoon)
  const [note, setNote] = useState('')
  const [callback, setCallback] = useState<CallbackChoice>({ kind: 'none' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const valid =
    !!outcome && (outcome !== 'promised' || !!promisedLocal) && (outcome !== 'other' || note.trim().length > 0)

  async function save() {
    if (!outcome) return
    let promisedAt: string | null = null
    if (outcome === 'promised') {
      const d = new Date(promisedLocal)
      if (Number.isNaN(d.getTime())) return setError('Pick the date and time they promised to pay.')
      if (d.getTime() <= Date.now()) return setError('The promised time must be later than now.')
      promisedAt = d.toISOString()
    }
    let callbackAt: string | null = null
    if (outcome !== 'promised' && outcome !== 'paid') {
      const cb = callbackTime(callback)
      if (cb.error) return setError(cb.error)
      callbackAt = cb.at
    }
    setSaving(true)
    setError(null)
    try {
      await logCustomerCall({
        accountNo,
        callerId,
        outcome,
        note: note.trim() || null,
        promisedAt,
        phoneDialed: call.phoneDialed,
        callStartedAt: call.callStartedAt,
        callbackAt,
      })
      onSaved()
    } catch (e) {
      setError(friendlyError(e, 'Could not save the outcome.', SLOW_SAVE_MESSAGE))
      setSaving(false)
    }
  }

  return (
    <Card className="space-y-3 border-l-4 border-amber-500 bg-amber-50">
      <div>
        <p className="font-semibold text-amber-900">How did the call go?</p>
        <p className="text-sm text-amber-800">
          Called {call.phoneDialed} at {formatDateTime(call.callStartedAt)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map((o) => {
          const active = outcome === o.value
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                setOutcome(o.value)
                setError(null)
              }}
              className={`min-h-12 rounded-xl border px-2 text-sm font-semibold ${
                active ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>

      {outcome === 'promised' && (
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Promised to pay on</span>
          <input
            type="datetime-local"
            value={promisedLocal}
            onChange={(e) => setPromisedLocal(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
        </label>
      )}

      {outcome && outcome !== 'promised' && outcome !== 'paid' && (
        <CallbackPicker value={callback} onChange={setCallback} />
      )}

      {outcome && (
        <label className="block text-sm">
          <span className="font-medium text-slate-700">{outcome === 'other' ? 'Note (required)' : 'Note (optional)'}</span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
        </label>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Button className="w-full" disabled={!valid || saving} onClick={() => void save()}>
        {saving ? 'Saving…' : 'Save outcome'}
      </Button>
    </Card>
  )
}