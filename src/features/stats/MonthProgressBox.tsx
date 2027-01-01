import { useEffect, useState } from 'react'
import { Card } from '../../shared/components'
import { formatPKR } from '../../shared/lib/format'
import { monthName } from '../../shared/lib/dueDates'
import { supabase } from '../../shared/lib/supabase'

// M17 (Maaz): per caller, how much of last month's unpaid is recovered (month_progress()).

type Row = { caller_id: string; name: string; total: number; recovered: number; left_count: number; left_amount: number }

export function MonthProgressBox({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const { data, error } = await supabase.rpc('month_progress')
      if (cancelled) return
      setError(error ? error.message : null)
      if (!error) setRows(data as Row[])
    })()
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  return (
    <Card className="space-y-2 overflow-x-auto">
      <h2 className="font-semibold text-slate-800">{monthName(-1)} and older · recovery this month</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-slate-500">Nothing carried over.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="py-1 pr-3 font-medium">Caller</th>
              <th className="py-1 pr-3 font-medium">Recovered</th>
              <th className="py-1 pr-3 font-medium">Left</th>
              <th className="py-1 font-medium">Left amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.caller_id} className="border-t border-slate-100 tabular-nums">
                <td className="py-1.5 pr-3 font-medium">{r.name}</td>
                <td className="py-1.5 pr-3">
                  {r.recovered} of {r.total}
                </td>
                <td className="py-1.5 pr-3">{r.left_count}</td>
                <td className="py-1.5">{formatPKR(r.left_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}
