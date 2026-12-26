import { useEffect, useState } from 'react'
import { Card } from '../../shared/components'
import { loadAppSpeed, type AppSpeed } from './dashboardApi'

// M14 (Maaz, manual 5.16): how fast the app is on each phone today. Numbers come from the phones
// (table app_events). Red when a caller had time-outs or a typical card load over 3 s.

const SLOW_CARD_MS = 3000

function seconds(ms: number | null): string {
  return ms == null ? '–' : `${(ms / 1000).toFixed(1)} s`
}

export function AppSpeedBox({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<AppSpeed[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadAppSpeed()
      .then((r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load the app speed.')
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  return (
    <Card className="space-y-2 overflow-x-auto">
      <h2 className="font-semibold text-slate-800">App speed · today</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-slate-500">Nobody has used the app today yet.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1 pr-3 font-medium">User</th>
              <th className="py-1 pr-3 font-medium">Queue</th>
              <th className="py-1 pr-3 font-medium">Card</th>
              <th className="py-1 pr-3 font-medium">Save</th>
              <th className="py-1 pr-3 font-medium">Time-outs</th>
              <th className="py-1 pr-3 font-medium">Login expired</th>
              <th className="py-1 font-medium">Unsent retries</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const bad = r.timeouts > 0 || (r.card_ms ?? 0) > SLOW_CARD_MS
              return (
                <tr key={r.user_id} className={`border-t border-slate-100 tabular-nums ${bad ? 'bg-red-50 text-red-700' : ''}`}>
                  <td className="py-1.5 pr-3 font-medium">{r.name}</td>
                  <td className="py-1.5 pr-3">{seconds(r.queue_ms)}</td>
                  <td className="py-1.5 pr-3">{seconds(r.card_ms)}</td>
                  <td className="py-1.5 pr-3">{seconds(r.save_ms)}</td>
                  <td className="py-1.5 pr-3">{r.timeouts}</td>
                  <td className="py-1.5 pr-3">{r.logins_expired}</td>
                  <td className="py-1.5">{r.unsent_retries}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <p className="text-xs text-slate-500">
        Typical (middle) times from opening to data shown, on each phone. Red: time-outs, or a card taking over 3 s.
      </p>
    </Card>
  )
}
