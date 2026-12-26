import { useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { Button } from '../../shared/components'
import { OUTCOME_LABEL, fmtDateTime } from '../../shared/lib/callLabels'
import { CORRECTABLE_OUTCOMES, correctCall } from './correctionsApi'

// M6 (Maaz, manual 5.12): "Correct" form under one of the caller's own calls in the call history.
// Changes the result, the promised time and the note; the call-back reminder can only be kept or removed.
// A reason is required. No time limit. The original stays visible to the admin.

type CorrectableCall = {
  id: number
  contact_type: string
  outcome: string
  promised_at: string | null
  callback_at: string | null
  note: string | null
}

/** An ISO time as the phone's local time, in the format a datetime-local input wants. */
function toLocalInput(iso: string) {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function tomorrowNoonIso() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(12, 0, 0, 0)
  return d.toISOString()
}

export function CorrectCallForm({
  call,
  onSaved,
  onCancel,
}: {
  call: CorrectableCall
  onSaved: () => void
  onCancel: () => void
}) {
  const options = CORRECTABLE_OUTCOMES[call.contact_type as 'customer' | 'guarantor'] ?? []
  const [outcome, setOutcome] = useState(call.outcome)
  const [promisedLocal, setPromisedLocal] = useState(toLocalInput(call.promised_at ?? tomorrowNoonIso()))
  const [note, setNote] = useState(call.note ?? '')
  const [keepCallback, setKeepCallback] = useState(true)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const showCallback = !!call.callback_at && outcome !== 'promised' && outcome !== 'paid'
  const valid = reason.trim().length > 0 && (outcome !== 'other' || note.trim().length > 0)

  async function save() {
    let promisedAt: string | null = null
    if (outcome === 'promised') {
      const d = new Date(promisedLocal)
      if (Number.isNaN(d.getTime())) return setError('Pick the date and time they promised to pay.')
      promisedAt = d.toISOString()
    }
    setSaving(true)
    setError(null)
    try {
      await correctCall({
        callId: call.id,
        outcome,
        promisedAt,
        note: note.trim() || null,
        keepCallback: showCallback && keepCallback,
        reason: reason.trim(),
      })
      onSaved()
    } catch (e) {
      setError(friendlyError(e, 'Could not save the correction.', SLOW_SAVE_MESSAGE))
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="font-semibold text-amber-900">Correct this call</p>

      <div className="grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => {
              setOutcome(o)
              setError(null)
            }}
            className={`min-h-11 rounded-xl border px-2 text-sm font-semibold ${
              outcome === o ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {OUTCOME_LABEL[o] ?? o}
          </button>
        ))}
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

      {showCallback && call.callback_at && (
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={keepCallback} onChange={(e) => setKeepCallback(e.target.checked)} />
          Keep the call-back reminder ({fmtDateTime(call.callback_at)})
        </label>
      )}

      <label className="block text-sm">
        <span className="font-medium text-slate-700">{outcome === 'other' ? 'Note (required)' : 'Note (optional)'}</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
      </label>

      <label className="block text-sm">
        <span className="font-medium text-slate-700">Why are you correcting it? (required)</span>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. pressed the wrong button"
          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
        />
      </label>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={saving} onClick={onCancel}>
          Cancel
        </Button>
        <Button className="flex-1" disabled={!valid || saving} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save correction'}
        </Button>
      </div>
    </div>
  )
}
