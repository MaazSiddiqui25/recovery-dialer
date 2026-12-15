// M4d-2 (Maaz): Stats page at /admin/stats (manual 5.10, section 9 M4d-2).
// One row per caller for a date range. Rules for each number are in the manual; the short
// explanations under the table say the same in plain words.

import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { karachiToday, shortDate } from '../../shared/lib/dueDates'
import { loadStats } from './statsApi'
import type { CallerStats } from './statsApi'
import { ChecksSummary } from '../checks/ChecksSummary'

const money = (n: number) => `Rs ${Math.round(n).toLocaleString('en-PK')}`
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '–')

function monthRange(today: string, back: number): [string, string] {
  const [y, m] = today.split('-').map(Number)
  const first = new Date(Date.UTC(y, m - 1 - back, 1))
  const last = back === 0 ? today : new Date(Date.UTC(y, m - back, 0)).toISOString().slice(0, 10)
  return [first.toISOString().slice(0, 10), last]
}

type Totals = Omit<CallerStats, 'caller_id' | 'username' | 'full_name' | 'active' | 'history_from' | 'history_to'>

function sumRows(rows: CallerStats[]): Totals {
  const t: Totals = {
    calls_made: 0, customers_called: 0, picked_up: 0, promises_made: 0, promises_kept: 0, promises_broken: 0,
    promises_pending: 0, promises_replaced: 0, amount_recovered: null, accounts_paid_in: 0, repo_claimed: 0,
    repo_confirmed: 0, repo_rejected: 0, repo_waiting: 0, timed_calls: 0, call_minutes_total: 0,
    call_minutes_avg: null, calls_over_30: 0, paid_now: 0, assigned_now: 0, corrections: 0,
  }
  const keys = [
    'calls_made', 'customers_called', 'picked_up', 'promises_made', 'promises_kept', 'promises_broken',
    'promises_pending', 'promises_replaced', 'accounts_paid_in', 'repo_claimed', 'repo_confirmed',
    'repo_rejected', 'repo_waiting', 'timed_calls', 'call_minutes_total', 'calls_over_30', 'paid_now', 'assigned_now',
    'corrections',
  ] as const
  for (const r of rows) {
    for (const k of keys) t[k] += r[k]
    if (r.amount_recovered !== null) t.amount_recovered = (t.amount_recovered ?? 0) + r.amount_recovered
  }
  t.call_minutes_avg = t.timed_calls > 0 ? Math.round((t.call_minutes_total / t.timed_calls) * 10) / 10 : null
  return t
}

export function StatsPage() {
  const today = karachiToday()
  const [from, setFrom] = useState(monthRange(today, 0)[0])
  const [to, setTo] = useState(today)
  const [rows, setRows] = useState<CallerStats[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const badRange = !from || !to || from > to

  const load = useCallback(async () => {
    if (!from || !to || from > to) return
    setLoading(true)
    setError(null)
    try {
      setRows(await loadStats(from, to, today))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [from, to, today])

  useEffect(() => {
    void load()
  }, [load])

  const pick = (back: number) => {
    const [f, t] = monthRange(today, back)
    setFrom(f)
    setTo(t)
  }

  const totals = sumRows(rows)
  const hist = rows.find((r) => r.history_to)
  const noHistory = rows.length > 0 && !hist

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-800">Stats</h1>
        <Button variant="secondary" onClick={() => void load()} disabled={loading || badRange}>
          Refresh
        </Button>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="text-slate-600">From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3"
            />
          </label>
          <Button variant="ghost" onClick={() => pick(0)}>
            This month
          </Button>
          <Button variant="ghost" onClick={() => pick(1)}>
            Last month
          </Button>
        </div>
        {badRange && <p className="text-sm text-red-600">"From" must be on or before "To".</p>}
        <p className="text-xs text-slate-500">
          {hist
            ? `Money and promises are checked against the OMS uploads from ${shortDate(hist.history_from!)} to ${shortDate(hist.history_to!)}. Upload the export every day to keep this accurate.`
            : 'Money recovered needs two OMS uploads: one before and one inside this range.'}
        </p>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-x-auto p-0">
        {loading ? (
          <p className="flex items-center gap-2 p-4 text-sm text-slate-500">
            <Spinner /> Working out the numbers…
          </p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No callers.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Caller</th>
                <th className="px-3 py-2 text-right font-medium">Calls</th>
                <th className="px-3 py-2 text-right font-medium">Customers called</th>
                <th className="px-3 py-2 text-right font-medium">Picked up</th>
                <th className="px-3 py-2 text-right font-medium">Promises</th>
                <th className="px-3 py-2 font-medium">Kept</th>
                <th className="px-3 py-2 text-right font-medium">Money recovered</th>
                <th className="px-3 py-2 text-right font-medium">Paid now</th>
                <th className="px-3 py-2 font-medium">Repo claims</th>
                <th className="px-3 py-2 font-medium">Call time (est.)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <StatsRow key={r.caller_id} name={r.full_name ?? r.username} sub={r.active ? r.username : `${r.username} · switched off`} s={r} noHistory={noHistory} />
              ))}
              {rows.length > 1 && <StatsRow name="Total" sub="" s={totals} noHistory={noHistory} bold />}
            </tbody>
          </table>
        )}
      </Card>

      {!badRange && <ChecksSummary from={from} to={to} />}

      <Card className="space-y-1 text-xs text-slate-500">
        <p><b>Calls</b>: customer and guarantor calls logged in the range (repo claims and WhatsApp aren't calls). <b>Picked up</b>: every result except no answer, blocked and wrong number.</p>
        <p><b>Kept</b>: a payment showed up in the first OMS upload after the promised day. <b>Broken</b>: an upload after that day shows no payment. <b>Pending</b>: no upload after that day yet. <b>Replaced</b>: a newer promise was made before the day came, so it's not counted as broken.</p>
        <p><b>Money recovered</b>: how much the remaining balance of the caller's customers went down between uploads in the range. Credited to whoever held the customer at the earlier upload; confirmed repos are left out.</p>
        <p><b>Paid now</b>: their customers in Paid right now (same as the dashboard), not limited to the dates. <b>Repo claims</b>: claims made in the range and what they are now.</p>
        <p><b>Call time</b>: from tapping Call to saving the result, so only an estimate. Calls over 30 minutes are left out (result probably logged late) and counted separately.</p>
        <p><b>Corrected</b>: how many call results the caller corrected in the range. Every number on this page uses the corrected result; the customer page shows the original.</p>
        <p>Calls, promises and call time stay at 0 until callers can save call results in the app.</p>
      </Card>
    </div>
  )
}

function StatsRow({ name, sub, s, noHistory, bold }: { name: string; sub: string; s: Totals; noHistory: boolean; bold?: boolean }) {
  const decided = s.promises_kept + s.promises_broken
  const cls = bold ? 'border-t-2 border-slate-300 bg-slate-50 font-semibold' : 'border-t border-slate-100'
  return (
    <tr className={`${cls} align-top`}>
      <td className="px-3 py-2">
        <p className="font-medium text-slate-800">{name}</p>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
      </td>
      <td className="px-3 py-2 text-right">
        {s.calls_made}
        {s.corrections > 0 && <span className="block text-xs text-amber-700">{s.corrections} corrected</span>}
      </td>
      <td className="px-3 py-2 text-right">{s.customers_called}</td>
      <td className="px-3 py-2 text-right">
        {s.picked_up}
        <span className="block text-xs text-slate-500">{pct(s.picked_up, s.calls_made)}</span>
      </td>
      <td className="px-3 py-2 text-right">{s.promises_made}</td>
      <td className="px-3 py-2">
        {decided > 0 ? (
          <span>
            {s.promises_kept} of {decided} <span className="text-slate-500">({pct(s.promises_kept, decided)})</span>
          </span>
        ) : (
          '–'
        )}
        {(s.promises_pending > 0 || s.promises_replaced > 0) && (
          <span className="block text-xs text-slate-500">
            {s.promises_pending > 0 && `${s.promises_pending} pending`}
            {s.promises_pending > 0 && s.promises_replaced > 0 && ' · '}
            {s.promises_replaced > 0 && `${s.promises_replaced} replaced`}
          </span>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        {noHistory || s.amount_recovered === null ? (
          <span className="text-xs text-slate-500">Not enough history yet</span>
        ) : (
          <>
            {money(s.amount_recovered)}
            <span className="block text-xs text-slate-500">{s.accounts_paid_in} customers</span>
          </>
        )}
      </td>
      <td className="px-3 py-2 text-right">
        {s.paid_now}
        <span className="block text-xs text-slate-500">of {s.assigned_now}</span>
      </td>
      <td className="px-3 py-2">
        {s.repo_claimed > 0 ? (
          <span>
            {s.repo_claimed}
            <span className="block text-xs text-slate-500">
              {s.repo_confirmed} confirmed · {s.repo_rejected} rejected · {s.repo_waiting} waiting
            </span>
          </span>
        ) : (
          '0'
        )}
      </td>
      <td className="px-3 py-2">
        {s.timed_calls > 0 ? (
          <span>
            {Math.round(s.call_minutes_total)} min
            <span className="block text-xs text-slate-500">avg {s.call_minutes_avg} min</span>
          </span>
        ) : (
          '–'
        )}
        {s.calls_over_30 > 0 && <span className="block text-xs text-amber-700">{s.calls_over_30} over 30 min</span>}
      </td>
    </tr>
  )
}