import { useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { Button, Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { GUARANTOR_OUTCOMES, logGuarantorCall, type GuarantorOutcome } from './guarantorsApi'
import { CallbackPicker, callbackTime, type CallbackChoice } from '../outcomes/CallbackPicker'

// Y3b: shown on the customer card after the caller tapped Call on a guarantor.
// Guarantor outcomes (manual 5.1); the note is optional.

export function GuarantorOutcomePanel({
  accountNo,
  callerId,
  call,
  onSaved,
}: {
  accountNo: string
  callerId: string
  call: { phoneDialed: string; callStartedAt: string; guarantorId: number; guarantorName: string | null }
  onSaved: () => void
}) {
  const [outcome, setOutcome] = useState<GuarantorOutcome | null>(null)
  const [note, setNote] = useState('')
  const [callback, setCallback] = useState<CallbackChoice>({ kind: 'none' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (!outcome) return
    const cb = callbackTime(callback)
    if (cb.error) return setError(cb.error)
    setSaving(true)
    setError(null)
    try {
      await logGuarantorCall({
        accountNo,
        callerId,
        guarantorId: call.guarantorId,
        outcome,
        note: note.trim() || null,
        phoneDialed: call.phoneDialed,
        callStartedAt: call.callStartedAt,
        callbackAt: cb.at,
      })
      onSaved()
    } catch (e) {
      setError(friendlyError(e, 'Could not save the outcome.', SLOW_SAVE_MESSAGE))
      setSaving(false)
    }
  }

  return (
    <Card className="space-y-3 border-l-4 border-sky-600 bg-sky-50">
      <div>
        <p className="font-semibold text-sky-900">How did the guarantor call go?</p>
        <p className="text-sm text-sky-800">
          Called {call.guarantorName ?? 'guarantor'} ({call.phoneDialed}) at {formatDateTime(call.callStartedAt)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {GUARANTOR_OUTCOMES.map((o) => {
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
                active ? 'border-sky-700 bg-sky-700 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>

      {outcome && <CallbackPicker value={callback} onChange={setCallback} />}

      {outcome && (
        <label className="block text-sm">
          <span className="font-medium text-slate-700">Note (optional)</span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
          />
        </label>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Button className="w-full" disabled={!outcome || saving} onClick={() => void save()}>
        {saving ? 'Saving…' : 'Save outcome'}
      </Button>
    </Card>
  )
}