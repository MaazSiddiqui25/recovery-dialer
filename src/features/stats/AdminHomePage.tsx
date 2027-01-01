// M-home a (Maaz): admin dashboard at /admin (manual 5.9). Reads only, changes nothing.
// Part a: data freshness, customers this month, callers table (customer columns).
// Part b (M3b-dash + M4a-dash): repo numbers, online / last seen, today's calls and promises.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AppSpeedBox } from './AppSpeedBox'
import { MonthProgressBox } from './MonthProgressBox'
import { Link } from 'react-router'
import { Button, Card, Spinner } from '../../shared/components'
import { hasInstallmentThisMonth, karachiToday, monthStatus } from '../../shared/lib/dueDates'
import { loadDashboard, loadRepoAndActivity } from './dashboardApi'
import { CustomerSearch } from '../customers/CustomerSearch'
import { TodayActivityList } from './TodayActivityList'
import type { ListKind } from './TodayActivityList'
import type { Activity, DashAccount, DashCaller, LastUpload, RepoMini } from './dashboardApi'

const REFRESH_MS = 60_000
const STALE_HOURS = 24
const ONLINE_MS = 2 * 60_000 // "Online now" = seen in the last 2 minutes (manual 5.9)
const OLD_CLAIM_DAYS = 3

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

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' })

/** "Online now" / "Last seen 5 min ago" / "2 h ago" / "yesterday 18:40" / "3 Dec 18:40" / "Never". */
function lastSeen(iso: string | null, now: number): { text: string; online: boolean } {
  if (!iso) return { text: 'Never', online: false }
  const t = new Date(iso).getTime()
  const ms = now - t
  if (ms < ONLINE_MS) return { text: 'Online now', online: true }
  const min = Math.floor(ms / 60_000)
  if (min < 60) return { text: `Last seen ${min} min ago`, online: false }
  const today = dayFmt.format(new Date(now))
  const day = dayFmt.format(new Date(t))
  if (day === today) return { text: `Last seen ${Math.floor(min / 60)} h ago`, online: false }
  const yesterday = dayFmt.format(new Date(now - 86_400_000))
  const hm = timeFmt.format(new Date(t))
  if (day === yesterday) return { text: `Last seen yesterday ${hm}`, online: false }
  const dm = new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short' })
  return { text: `Last seen ${dm} ${hm}`, online: false }
}

function assignLink(params: { status?: string; owner?: string }): string {
  const q = new URLSearchParams()
  if (params.status) q.set('status', params.status)
  if (params.owner) q.set('owner', params.owner)
  const s = q.toString()
  return `/admin/assign${s ? `?${s}` : ''}`
}

/** M10: the numbers open the customer list (each row opens the customer page); same filters. */
function listLink(params: { status?: string; owner?: string }): string {
  const q = new URLSearchParams()
  if (params.status) q.set('status', params.status)
  if (params.owner) q.set('owner', params.owner)
  const s = q.toString()
  return `/admin/customer-list${s ? `?${s}` : ''}`
}

export function AdminHomePage() {
  const [accounts, setAccounts] = useState<DashAccount[]>([])
  const [callers, setCallers] = useState<DashCaller[]>([])
  const [lastUpload, setLastUpload] = useState<LastUpload | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [repo, setRepo] = useState<RepoMini[]>([])
  const [confirmedThisMonth, setConfirmedThisMonth] = useState(0)
  const [activity, setActivity] = useState<Activity[]>([])
  const [promisesDueToday, setPromisesDueToday] = useState(0)
  const [openList, setOpenList] = useState<ListKind | null>(null) // M-home c: list under Today's activity
  const toggleList = (k: ListKind) => setOpenList((cur) => (cur === k ? null : k))

  const refresh = useCallback(async () => {
    setRefreshing(true)
    try {
      const [d, extra] = await Promise.all([loadDashboard(), loadRepoAndActivity(karachiToday())])
      setAccounts(d.accounts)
      setCallers(d.callers)
      setLastUpload(d.lastUpload)
      setRepo(extra.repo)
      setConfirmedThisMonth(extra.confirmedThisMonth)
      setActivity(extra.activity)
      setPromisesDueToday(extra.promisesDueToday)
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

  const repoState = useMemo(() => new Map(repo.map((r) => [r.account_no, r.state])), [repo])

  const { totals, unassigned, perCaller, repoWaitingByCaller, confirmedActive } = useMemo(() => {
    const totals = emptyCounts()
    const perCaller = new Map<string, Counts>()
    const repoWaitingByCaller = new Map<string, number>()
    let unassigned = 0
    let confirmedActive = 0
    for (const a of accounts) {
      const rs = repoState.get(a.account_no)
      if (a.caller_id && (rs === 'potential' || rs === 'forwarded')) {
        repoWaitingByCaller.set(a.caller_id, (repoWaitingByCaller.get(a.caller_id) ?? 0) + 1)
      }
      // Confirmed repos leave the month counts (callers don't see them either), manual 5.9.
      if (rs === 'confirmed') {
        confirmedActive++
        continue
      }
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
    return { totals, unassigned, perCaller, repoWaitingByCaller, confirmedActive }
  }, [accounts, today, repoState])

  const activityById = useMemo(() => new Map(activity.map((a) => [a.caller_id, a])), [activity])
  const waitingClaims = repo.filter((r) => r.state === 'potential' || r.state === 'forwarded')
  const oldClaims = waitingClaims.filter((r) => Date.now() - new Date(r.set_at).getTime() > OLD_CLAIM_DAYS * 86_400_000)
  const totalCalls = activity.reduce((s, a) => s + a.calls_today, 0)
  const totalPromises = activity.reduce((s, a) => s + a.promises_today, 0)
  const now = Date.now()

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

      <CustomerSearch />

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
          <Tile to={listLink({ status: 'due_today' })} value={totals.due_today} label="Due today" tone="amber" />
          <Tile to={listLink({ status: 'unpaid' })} value={totals.unpaid} label="Unpaid" tone="red" />
          <Tile to={listLink({ status: 'due_later' })} value={totals.due_later} label="Due later" tone="slate" />
          <Tile
            to={listLink({ status: 'paid' })}
            value={totals.paid}
            label={`Paid${dueThisMonth > 0 ? ` (${Math.round((totals.paid * 100) / dueThisMonth)}%)` : ''}`}
            tone="green"
          />
          <Tile to={listLink({ status: 'new_sales' })} value={totals.new_sales} label="New sales (next month)" tone="slate" />
          <Tile to={listLink({ owner: 'unassigned' })} value={unassigned} label="Unassigned" tone={unassigned ? 'amber' : 'slate'} />
          <Tile to={listLink({ status: 'behind' })} value={money(totals.behindAmount)} label="Total behind" tone="red" small />
        </div>
        <p className="text-xs text-slate-500">
          {dueThisMonth} customers have an installment this month. Due today + Unpaid + Due later + Paid + New sales ={' '}
          {totals.total}.{confirmedActive > 0 && ` ${confirmedActive} confirmed repo${confirmedActive === 1 ? '' : 's'} not counted (see Repo).`} Tap a
          number to see the list.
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
                <th className="p-2 text-right">Calls today</th>
                <th className="p-2">First – last call</th>
                <th className="p-2 text-right">Promises</th>
                <th className="p-2 text-right">Repo waiting</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {callers.map((c) => {
                const n = perCaller.get(c.id) ?? emptyCounts()
                const owner = c.username
                const act = activityById.get(c.id)
                const seen = lastSeen(act?.last_seen_at ?? null, now)
                const waiting = repoWaitingByCaller.get(c.id) ?? 0
                return (
                  <tr key={c.id}>
                    <td className="p-2">
                      <div className="font-medium text-slate-800">{c.full_name ?? c.username}</div>
                      <div className="text-xs text-slate-500">{c.username}</div>
                      <div className={`text-xs ${seen.online ? 'font-semibold text-emerald-700' : 'text-slate-400'}`}>
                        {seen.online ? '● ' : ''}
                        {seen.text}
                      </div>
                    </td>
                    <NumCell to={listLink({ owner })} value={n.total} />
                    <NumCell to={listLink({ owner, status: 'due_today' })} value={n.due_today} className="text-amber-700" />
                    <NumCell to={listLink({ owner, status: 'unpaid' })} value={n.unpaid} className="text-red-700" />
                    <td className="p-2 text-right">
                      <Link to={listLink({ owner, status: 'due_later' })} className="underline decoration-slate-300">
                        {n.due_later}
                      </Link>
                      {n.new_sales > 0 && (
                        <Link
                          to={listLink({ owner, status: 'new_sales' })}
                          className="ml-1 text-xs text-slate-500 underline decoration-slate-300"
                        >
                          +{n.new_sales} new
                        </Link>
                      )}
                    </td>
                    <NumCell to={listLink({ owner, status: 'paid' })} value={n.paid} className="text-emerald-700" />
                    <td className="p-2 text-right">
                      <Link to={listLink({ owner, status: 'behind' })} className="underline decoration-slate-300">
                        {money(n.behindAmount)}
                      </Link>
                    </td>
                    <td className="p-2 text-right">{act?.calls_today ?? 0}</td>
                    <td className="p-2 whitespace-nowrap text-slate-600">
                      {act?.first_call_at && act?.last_call_at
                        ? `${timeFmt.format(new Date(act.first_call_at))} – ${timeFmt.format(new Date(act.last_call_at))}`
                        : '–'}
                    </td>
                    <td className="p-2 text-right">{act?.promises_today ?? 0}</td>
                    <td className="p-2 text-right">
                      {waiting > 0 ? (
                        <Link to="/admin/repo" className="font-semibold text-amber-700 underline decoration-amber-300">
                          {waiting}
                        </Link>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">
          "Online now" = app open in the last 2 minutes. During a phone call the app is in the background, so "last seen"
          pauses; check the last call time too. Calls and promises fill in once callers log call results.
        </p>
      </Card>

      {/* ---------- 4. Repo / 5. Today's activity ---------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-slate-800">Repo</h2>
            <Link to="/admin/repo" className="text-sm text-slate-600 underline">
              Open repo page
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Tile to="/admin/repo" value={waitingClaims.length} label="Claims waiting" tone={waitingClaims.length ? 'amber' : 'slate'} />
            <Tile to="/admin/repo" value={oldClaims.length} label={`Older than ${OLD_CLAIM_DAYS} days`} tone={oldClaims.length ? 'red' : 'slate'} />
            <Tile to="/admin/repo" value={confirmedThisMonth} label="Confirmed this month" tone="green" />
          </div>
        </Card>
        <Card className="space-y-2">
          <h2 className="font-semibold text-slate-800">Today's activity</h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <StatBox value={totalCalls} label="Calls today" open={openList === 'calls'} onClick={() => toggleList('calls')} />
            <StatBox
              value={totalPromises}
              label="Promises made"
              open={openList === 'promises_made'}
              onClick={() => toggleList('promises_made')}
            />
            <StatBox
              value={promisesDueToday}
              label="Promises due today"
              open={openList === 'promises_due'}
              onClick={() => toggleList('promises_due')}
            />
          </div>
          <p className="text-xs text-slate-500">Tap a number to see the customers.</p>
        </Card>
      </div>

      {openList && (
        <TodayActivityList
          kind={openList}
          today={today}
          callers={activity}
          refreshKey={updatedAt?.getTime() ?? 0}
          onClose={() => setOpenList(null)}
        />
      )}

      <MonthProgressBox refreshKey={updatedAt?.getTime() ?? 0} />

      <AppSpeedBox refreshKey={updatedAt?.getTime() ?? 0} />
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

/** A "Today's activity" number; tapping it opens (or closes) its list (M-home c). */
function StatBox(props: { value: number; label: string; open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.open}
      className={`rounded-xl p-2 text-slate-800 hover:ring-1 hover:ring-slate-300 ${
        props.open ? 'bg-emerald-100 ring-1 ring-emerald-500' : 'bg-slate-50'
      }`}
    >
      <div className="text-2xl font-bold">{props.value}</div>
      <div className="text-xs">{props.label}</div>
    </button>
  )
}