// M-home a (Maaz): admin dashboard at /admin (manual 5.9). Reads only, changes nothing.
// Part a: data freshness, customers this month, callers table (customer columns).
// Online / calls / promises arrive with M4a, repo numbers with M3b.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Spinner } from '../../shared/components'
import { hasInstallmentThisMonth, karachiToday, monthStatus } from '../../shared/lib/dueDates'
import { loadDashboard } from './dashboardApi'
import type { DashAccount, DashCaller, LastUpload } from './dashboardApi'

const REFRESH_MS = 60_000
const STALE_HOURS = 24

/** Dashboard groups: the four month statuses, with new sales kept apart (manual 5.9). */
type Group = 'due_today' | 'unpaid' | 'due_later' | 'paid' | 'new_sales'

type Counts = Record<Group, number> & { total: number; behindAmount: number }

function emptyCounts(): Counts {
  return { total: 0, due_today: 0, unpaid: 0, due_later: 0, paid: 0, new_sales: 0, behindAmount: 0 }
}

function groupOf(a: DashAccount, today: string): Group {
  return hasInstallmentThisMonth(a, today) ? monthStatus(a, today) : 'new_sales'
}

const money = (n: number) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' })
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

function assignLink(params: { status?: string; owner?: string }): string {
  const q = new URLSearchParams()
  if (params.status) q.set('status', params.status)
  if (params.owner) q.set('owner', params.owner)
  const s = q.toString()
  return `/admin/assign${s ? `?${s}` : ''}`
}

export function AdminHomePage() {
  const [accounts, setAccounts] = useState<DashAccount[]>([])
  const [callers, setCallers] = useState<DashCaller[]>([])
  const [lastUpload, setLastUpload] = useState<LastUpload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const d = await loadDashboard()
      setAccounts(d.accounts)
      setCallers(d.callers)
      setLastUpload(d.lastUpload)
      setUpdatedAt(new Date())
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Load now, then every 60 s while the page is on screen; refresh at once when it comes back.
  useEffect(() => {
    refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const today = karachiToday()

  const { totals, unassigned, perCaller } = useMemo(() => {
    const totals = emptyCounts()
    const perCaller = new Map<string, Counts>()
    let unassigned = 0
    for (const a of accounts) {
      const g = groupOf(a, today)
      totals.total++
      totals[g]++
      totals.behindAmount += a.arrears
      if (!a.caller_id) {
        unassigned++
        continue
      }
      const c = perCaller.get(a.caller_id) ?? emptyCounts()
      c.total++
      c[g]++
      c.behindAmount += a.arrears
      perCaller.set(a.caller_id, c)
    }
    return { totals, unassigned, perCaller }
  }, [accounts, today])

  if (loading) {
    return (
      <div className="flex justify-center p-10">
        <Spinner className="h-8 w-8 text-emerald-600" />
      </div>
    )
  }

  const monthName = new Date(today + 'T00:00:00Z').toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const uploadAgeHours = lastUpload ? (Date.now() - new Date(lastUpload.created_at).getTime()) / 3_600_000 : null
  const stale = uploadAgeHours === null || uploadAgeHours > STALE_HOURS
  const dueThisMonth = totals.due_today + totals.unpaid + totals.due_later + totals.paid

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-slate-800">Dashboard</h1>
        <div className="flex items-center gap-3 text-sm text-slate-500">
          {updatedAt && <span>Updated {timeFmt.format(updatedAt)}</span>}
          <Button variant="secondary" className="min-h-9 px-3 text-sm" loading={refreshing} onClick={refresh}>
            Refresh
          </Button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {/* ---------- 1. Data freshness ---------- */}
      <Card
        className={`flex flex-wrap items-center justify-between gap-3 ${stale ? 'bg-red-50 ring-red-200' : ''}`}
      >
        <div>
          <h2 className="font-semibold text-slate-800">OMS data</h2>
          {lastUpload ? (
            <p className="text-sm text-slate-600">
              Last upload {dateTimeFmt.format(new Date(lastUpload.created_at))}
              {lastUpload.file_name && <> · {lastUpload.file_name}</>}
              {lastUpload.total_rows !== null && <> · {lastUpload.total_rows} rows</>}
            </p>
          ) : (
            <p className="text-sm text-slate-600">Nothing uploaded yet.</p>
          )}
          {stale && (
            <p className="mt-1 text-sm font-semibold text-red-700">
              {uploadAgeHours === null
                ? 'Upload the OMS accounts export to start.'
                : `Data is ${Math.floor(uploadAgeHours)} h old: upload today's OMS export.`}
            </p>
          )}
        </div>
        <Link
          to="/admin/upload"
          className={`inline-flex min-h-11 items-center rounded-xl px-4 font-semibold ${
            stale ? 'bg-red-600 text-white' : 'border border-slate-300 bg-white text-slate-800'
          }`}
        >
          Upload export
        </Link>
      </Card>

      {/* ---------- 2. Customers this month ---------- */}
      <Card className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-slate-800">Customers · {monthName}</h2>
          <Link to={assignLink({})} className="text-sm text-slate-600 underline">
            {totals.total} active accounts
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4 lg:grid-cols-7">
          <Tile to={assignLink({ status: 'due_today' })} value={totals.due_today} label="Due today" tone="amber" />
          <Tile to={assignLink({ status: 'unpaid' })} value={totals.unpaid} label="Unpaid" tone="red" />
          <Tile to={assignLink({ status: 'due_later' })} value={totals.due_later} label="Due later" tone="slate" />
          <Tile
            to={assignLink({ status: 'paid' })}
            value={totals.paid}
            label={`Paid${dueThisMonth > 0 ? ` (${Math.round((totals.paid * 100) / dueThisMonth)}%)` : ''}`}
            tone="green"
          />
          <Tile to={assignLink({ status: 'new_sales' })} value={totals.new_sales} label="New sales (next month)" tone="slate" />
          <Tile to={assignLink({ owner: 'unassigned' })} value={unassigned} label="Unassigned" tone={unassigned ? 'amber' : 'slate'} />
          <Tile to={assignLink({ status: 'behind' })} value={money(totals.behindAmount)} label="Total behind" tone="red" small />
        </div>
        <p className="text-xs text-slate-500">
          {dueThisMonth} customers have an installment this month. Due today + Unpaid + Due later + Paid + New sales ={' '}
          {totals.total}. Tap a number to see the list.
        </p>
      </Card>

      {/* ---------- 3. Callers ---------- */}
      <Card className="overflow-x-auto p-0">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold text-slate-800">Callers</h2>
        </div>
        {callers.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No active callers. Add one on the Assign page.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2">Caller</th>
                <th className="p-2 text-right">Assigned</th>
                <th className="p-2 text-right">Due today</th>
                <th className="p-2 text-right">Unpaid</th>
                <th className="p-2 text-right">Due later</th>
                <th className="p-2 text-right">Paid</th>
                <th className="p-2 text-right">Behind amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {callers.map((c) => {
                const n = perCaller.get(c.id) ?? emptyCounts()
                const owner = c.username
                return (
                  <tr key={c.id}>
                    <td className="p-2">
                      <div className="font-medium text-slate-800">{c.full_name ?? c.username}</div>
                      <div className="text-xs text-slate-500">{c.username}</div>
                    </td>
                    <NumCell to={assignLink({ owner })} value={n.total} />
                    <NumCell to={assignLink({ owner, status: 'due_today' })} value={n.due_today} className="text-amber-700" />
                    <NumCell to={assignLink({ owner, status: 'unpaid' })} value={n.unpaid} className="text-red-700" />
                    <td className="p-2 text-right">
                      <Link to={assignLink({ owner, status: 'due_later' })} className="underline decoration-slate-300">
                        {n.due_later}
                      </Link>
                      {n.new_sales > 0 && (
                        <Link
                          to={assignLink({ owner, status: 'new_sales' })}
                          className="ml-1 text-xs text-slate-500 underline decoration-slate-300"
                        >
                          +{n.new_sales} new
                        </Link>
                      )}
                    </td>
                    <NumCell to={assignLink({ owner, status: 'paid' })} value={n.paid} className="text-emerald-700" />
                    <td className="p-2 text-right">
                      <Link to={assignLink({ owner, status: 'behind' })} className="underline decoration-slate-300">
                        {money(n.behindAmount)}
                      </Link>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
          Online / last seen, calls today, first and last call, promises: starts with M4a. Repo claims waiting: starts
          with M3b.
        </p>
      </Card>

      {/* ---------- 4. Repo / 5. Today's activity (later parts) ---------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-slate-800">Repo</h2>
          <p className="mt-1 text-sm text-slate-400">Starts with M3b (claims waiting, older than 3 days, confirmed this month).</p>
        </Card>
        <Card>
          <h2 className="font-semibold text-slate-800">Today's activity</h2>
          <p className="mt-1 text-sm text-slate-400">Starts with M4a (calls today, promises made, promises due today).</p>
        </Card>
      </div>
    </div>
  )
}

const tileTones = {
  amber: 'bg-amber-50 text-amber-800',
  red: 'bg-red-50 text-red-700',
  green: 'bg-emerald-50 text-emerald-700',
  slate: 'bg-slate-50 text-slate-800',
} as const

function Tile(props: { to: string; value: number | string; label: string; tone: keyof typeof tileTones; small?: boolean }) {
  return (
    <Link to={props.to} className={`rounded-xl p-2 hover:ring-1 hover:ring-slate-300 ${tileTones[props.tone]}`}>
      <div className={`${props.small ? 'text-lg' : 'text-2xl'} font-bold`}>{props.value}</div>
      <div className="text-xs">{props.label}</div>
    </Link>
  )
}

function NumCell(props: { to: string; value: number; className?: string }) {
  return (
    <td className="p-2 text-right">
      <Link to={props.to} className={`underline decoration-slate-300 ${props.className ?? ''}`}>
        {props.value}
      </Link>
    </td>
  )
}