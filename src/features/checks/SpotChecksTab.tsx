// M7b (Maaz): Spot-checks tab on /admin/checks (manual 5.13 "M7b"). Pick a few random calls per
// caller for a day, call those customers, and record whether the call really happened.

import { useState } from 'react'
import { Link } from 'react-router'
import { Badge, Button } from '../../shared/components'
import { contactLabel, fmtDateTime, outcomeLabel, promisedFor } from '../../shared/lib/callLabels'
import { pickSpotChecks, recordSpotCheck } from './checksApi'
import type { SpotResult, SpotRow } from './checksApi'

const RESULTS: { value: SpotResult; label: string; tone: 'green' | 'red' | 'amber' | 'neutral' }[] = [
  { value: 'confirmed', label: 'Confirmed', tone: 'green' },
  { value: 'not_called', label: 'Nobody called', tone: 'red' },
  { value: 'different_answer', label: 'Different answer', tone: 'amber' },
  { value: 'unreachable', label: "Couldn't reach", tone: 'neutral' },
]
const NEEDS_NOTE = new Set<SpotResult>(['not_called', 'different_answer'])

function yesterday(today: string) {
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

export function SpotChecksTab({
  rows,
  today,
  nameOf,
  onChanged,
}: {
  rows: SpotRow[]
  today: string
  nameOf: Map<string, string>
  onChanged: () => void
}) {
  const [day, setDay] = useState(yesterday(today))
  const [picking, setPicking] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  async function pick() {
    setPicking(true)
    setMessage(null)
    try {
      const n = await pickSpotChecks(day, 5)
      setMessage(n === 0 ? 'Nothing new to pick for that day (already picked, or no calls).' : `Picked ${n} calls.`)
      onChanged()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e))
    } finally {
      setPicking(false)
    }
  }

  const left = rows.filter((r) => !r.result).length
  const days = [...new Set(rows.map((r) => r.check_date))]

  return (
    <div className="space-y-4 p-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm">
          <span className="text-slate-600">Day to check</span>
          <input
            type="date"
            value={day}
            max={today}
            onChange={(e) => setDay(e.target.value)}
            className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3"
          />
        </label>
        <Button onClick={() => void pick()} disabled={!day || picking}>
          {picking ? 'Picking…' : 'Pick checks'}
        </Button>
        <p className="text-sm font-medium text-slate-700">{left} left to check</p>
      </div>
      {message && <p className="text-sm text-slate-600">{message}</p>}
      <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-600">
        Ask: "Did anyone from Qist Bazaar call you on &lt;day&gt;? What did you tell them?" Ask neutrally; don't name the
        caller or the result first. One failed check is not proof (customers forget, or a relative picked up); look for
        a pattern.
      </p>

      {rows.length === 0 && <p className="text-sm text-slate-500">No spot-checks in these dates. Pick a day above.</p>}

      {days.map((d) => (
        <div key={d} className="space-y-2">
          <h3 className="font-semibold text-slate-800">Calls of {d}</h3>
          {rows
            .filter((r) => r.check_date === d)
            .sort((a, b) => (nameOf.get(a.caller_id) ?? '').localeCompare(nameOf.get(b.caller_id) ?? '') || a.id - b.id)
            .map((r) => (
              <SpotCard key={r.id} row={r} caller={nameOf.get(r.caller_id) ?? '?'} onSaved={onChanged} />
            ))}
        </div>
      ))}
    </div>
  )
}

function SpotCard({ row, caller, onSaved }: { row: SpotRow; caller: string; onSaved: () => void }) {
  const [note, setNote] = useState(row.note ?? '')
  const [saving, setSaving] = useState<SpotResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = RESULTS.find((x) => x.value === row.result)
  const numbers = [...new Set([row.call?.phone_dialed, ...row.phones].filter((p): p is string => !!p))]

  async function save(result: SpotResult) {
    if (NEEDS_NOTE.has(result) && !note.trim()) return setError('Write what the customer said.')
    setSaving(result)
    setError(null)
    try {
      await recordSpotCheck(row.id, result, note.trim() || null)
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Link
            to={`/admin/customers/${encodeURIComponent(row.account_no)}`}
            className="font-semibold text-emerald-800 underline decoration-emerald-200"
          >
            {row.customer_name || 'Unknown customer'}
          </Link>
          <span className="text-xs text-slate-500"> · {row.account_no} · caller {caller}</span>
        </div>
        {current ? <Badge tone={current.tone}>{current.label}</Badge> : <Badge tone="amber">Not checked yet</Badge>}
      </div>
      {row.call && (
        <p className="text-slate-700">
          {fmtDateTime(row.call.logged_at)} · {contactLabel(row.call)} · <b>{outcomeLabel(row.call)}</b>
          {row.call.promised_at ? ` · promised for ${promisedFor(row.call)}` : ''}
          {row.call.note ? ` · "${row.call.note}"` : ''}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {numbers.map((p) => (
          <a key={p} href={`tel:${p}`} className="font-semibold text-emerald-700 underline">
            📞 {p}
            {p === row.call?.phone_dialed ? ' (dialed)' : ''}
          </a>
        ))}
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What did the customer say? (required for Nobody called / Different answer)"
        className="block w-full rounded-lg border border-slate-300 px-3 py-2"
      />
      <div className="flex flex-wrap gap-2">
        {RESULTS.map((x) => (
          <button
            key={x.value}
            type="button"
            disabled={saving !== null}
            onClick={() => void save(x.value)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
              row.result === x.value ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {saving === x.value ? 'Saving…' : x.label}
          </button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
