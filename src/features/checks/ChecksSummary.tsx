// M7a (Maaz): the "Checks" table on the Stats page (manual 5.10 "From M7"). Same loader as the Checks
// page, so the numbers always match its tabs. Each number opens the matching tab for that caller.

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Card, Spinner } from '../../shared/components'
import { NOT_CALLED_DAYS, loadCheckCounts } from './checksApi'
import type { CallerCounts, CheckCaller } from './checksApi'

export function ChecksSummary({ from, to }: { from: string; to: string }) {
  const [data, setData] = useState<{ callers: CheckCaller[]; counts: Map<string, CallerCounts> } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!from || !to || from > to) return
    let stale = false
    setData(null)
    setError(null)
    loadCheckCounts(from, to)
      .then((d) => {
        if (!stale) setData(d)
      })
      .catch((e: unknown) => {
        if (!stale) setError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      stale = true
    }
  }, [from, to])

  const link = (tab: string, username: string) => `/admin/checks?tab=${tab}&caller=${encodeURIComponent(username)}`

  return (
    <Card className="overflow-x-auto p-0">
      <div className="px-3 pt-3">
        <h2 className="font-semibold text-slate-800">Checks</h2>
        <p className="text-xs text-slate-500">
          Too quick, Paid not seen and Spot-checks use the dates above; Not called and Stuck are as of now (who holds the customer
          today). Tap a number to see the customers on the Checks page.
        </p>
      </div>
      {error && <p className="p-3 text-sm text-red-600">{error}</p>}
      {!data && !error ? (
        <p className="flex items-center gap-2 p-3 text-sm text-slate-500">
          <Spinner /> Checking the calls…
        </p>
      ) : data ? (
        <table className="mt-2 w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Caller</th>
              <th className="px-3 py-2 font-medium">Too quick</th>
              <th className="px-3 py-2 font-medium">Paid not seen</th>
              <th className="px-3 py-2 font-medium">Not called {NOT_CALLED_DAYS}+ days</th>
              <th className="px-3 py-2 font-medium">Stuck</th>
              <th className="px-3 py-2 font-medium">Spot-checks failed</th>
            </tr>
          </thead>
          <tbody>
            {data.callers
              .filter((c) => c.active || data.counts.has(c.id))
              .map((c) => {
                const n = data.counts.get(c.id) ?? { quick: 0, quick_of: 0, paid_unseen: 0, paid_checked: 0, not_called: 0, stuck: 0, spot_failed: 0, spot_checked: 0 }
                return (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-800">{c.full_name || c.username}</td>
                    <td className="px-3 py-2">
                      <Link to={link('quick', c.username)} className={n.quick > 0 ? 'text-red-700 underline' : 'underline'}>
                        {n.quick} of {n.quick_of}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <Link to={link('paid_unseen', c.username)} className={n.paid_unseen > 0 ? 'text-red-700 underline' : 'underline'}>
                        {n.paid_unseen} of {n.paid_checked} checked
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <Link to={link('not_called', c.username)} className={n.not_called > 0 ? 'text-amber-700 underline' : 'underline'}>
                        {n.not_called}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <Link to={link('stuck', c.username)} className="underline">
                        {n.stuck}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      <Link to={link('spot', c.username)} className={n.spot_failed > 0 ? 'text-red-700 underline' : 'underline'}>
                        {n.spot_failed} of {n.spot_checked} checked
                      </Link>
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      ) : null}
    </Card>
  )
}
