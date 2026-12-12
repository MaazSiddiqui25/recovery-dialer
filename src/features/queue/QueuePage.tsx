import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatDateTime, formatPKR } from '../../shared/lib/format'
import {
  dueDay,
  hasInstallmentThisMonth,
  karachiToday,
  monthStatus,
  shortDate,
  type MonthStatus,
} from '../../shared/lib/dueDates'
import { fetchQueue, type QueueRow } from './queueApi'
import { OUTCOME_LABELS } from './label'
import { getPendingCall } from './pendingCall'
import { PendingCallBanner } from './PendingCallBanner'
import { useAuth } from '../../shared/lib/authContext'
import { ReminderPrompt } from '../callbacks/ReminderPrompt'

// Tabs and order follow manual section 6, "Queue tabs" (Y1d).
// Which status tab a customer is in comes ONLY from monthStatus() in the shared dueDates.ts.

type TabKey = 'callbacks' | MonthStatus

const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: 'callbacks', label: 'Callbacks', empty: 'No callbacks are due right now.' },
  { key: 'due_today', label: 'Due today', empty: 'Nobody is due today.' },
  { key: 'unpaid', label: 'Unpaid', empty: 'Nobody is unpaid right now.' },
  { key: 'due_later', label: 'Due later', empty: 'Nobody is due later this month.' },
  { key: 'paid', label: 'Paid', empty: 'Nobody has paid this month yet.' },
]
const DEFAULT_TAB: TabKey = 'due_today'

const STATUS_LABELS: Record<MonthStatus, string> = {
  due_today: 'Due today',
  unpaid: 'Unpaid',
  due_later: 'Due later',
  paid: 'Paid',
}

type Item = { row: QueueRow; status: MonthStatus; newSale: boolean; callbackDue: boolean }

const arrearsOf = (r: QueueRow) => Number(r.arrears ?? 0)
const timeOf = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.MAX_SAFE_INTEGER)
const nameOf = (r: QueueRow) => r.customer_name ?? ''
const dueDayOf = (r: QueueRow) => dueDay(r.next_due_date) ?? 99

/** A callback is due once its time has passed, until any call is logged after it. */
function isCallbackDue(row: QueueRow, now: number) {
  if (!row.next_callback_at) return false
  const callbackAt = new Date(row.next_callback_at).getTime()
  if (callbackAt > now) return false
  return !row.last_call_at || new Date(row.last_call_at).getTime() < callbackAt
}

export function QueuePage() {
  const { session } = useAuth()
  const [pending, setPending] = useState(() => getPendingCall(session?.user.id))
  const [rows, setRows] = useState<QueueRow[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // The tab is kept in the address (?tab=unpaid), so Back from a customer returns to the same tab.
  // Unknown or old values (Y1c's "all", "behind") fall back to Due today.
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : DEFAULT_TAB
  const selectTab = (key: TabKey) => setParams(key === DEFAULT_TAB ? {} : { tab: key }, { replace: true })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchQueue())
      setNow(Date.now())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the queue.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const lists = useMemo(() => {
    const today = karachiToday()
    const items: Item[] = rows.map((row) => ({
      row,
      status: monthStatus(row, today),
      newSale: !hasInstallmentThisMonth(row, today),
      callbackDue: isCallbackDue(row, now),
    }))
    const byStatus = (s: MonthStatus) => items.filter((i) => i.status === s)

    return {
      // callback due, earliest first
      callbacks: items
        .filter((i) => i.callbackDue)
        .sort((a, b) => timeOf(a.row.next_callback_at) - timeOf(b.row.next_callback_at)),
      // behind first by biggest arrears, then the rest
      due_today: byStatus('due_today').sort(
        (a, b) => arrearsOf(b.row) - arrearsOf(a.row) || nameOf(a.row).localeCompare(nameOf(b.row)),
      ),
      // biggest arrears first, then earliest due day
      unpaid: byStatus('unpaid').sort(
        (a, b) => arrearsOf(b.row) - arrearsOf(a.row) || dueDayOf(a.row) - dueDayOf(b.row),
      ),
      // earliest due day first; new sales at the end, by first installment date
      due_later: byStatus('due_later').sort((a, b) => {
        if (a.newSale !== b.newSale) return a.newSale ? 1 : -1
        if (a.newSale) {
          return (a.row.first_installment_due ?? '9999-12-31').localeCompare(b.row.first_installment_due ?? '9999-12-31')
        }
        return dueDayOf(a.row) - dueDayOf(b.row)
      }),
      // earliest due day first
      paid: byStatus('paid').sort((a, b) => dueDayOf(a.row) - dueDayOf(b.row)),
    } satisfies Record<TabKey, Item[]>
  }, [rows, now])

  const current = TABS.find((t) => t.key === tab)!
  const visible = lists[tab]

  return (
    <div className="space-y-4">
      {pending && <PendingCallBanner call={pending} onDismiss={() => setPending(null)} />}
              {session && <ReminderPrompt userId={session.user.id} />}

      {/* Tabs with counts */}
      <div role="tablist" className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((t) => {
          const active = t.key === tab
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(t.key)}
              className={`rounded-lg px-0.5 py-2 text-center transition ${
                active ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <span className="block text-lg font-bold leading-tight">{loading ? '–' : lists[t.key].length}</span>
              <span className="block text-[11px] leading-tight">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">
            {current.label} ({visible.length})
          </h2>
          {!loading && !error && <p className="text-xs text-slate-500">{rows.length} customers in total</p>}
        </div>
        <Button variant="secondary" onClick={() => void load()} disabled={loading}>
          Refresh
        </Button>
      </div>

      {loading && (
        <div className="flex justify-center py-12 text-emerald-600">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {!loading && error && (
        <Card>
          <EmptyState
            title="Couldn't load your queue"
            message={error}
            action={<Button onClick={() => void load()}>Try again</Button>}
          />
        </Card>
      )}

      {!loading && !error && visible.length === 0 && (
        <Card>
          <EmptyState title="Nothing here" message={current.empty} />
        </Card>
      )}

      {!loading && !error && visible.length > 0 && (
        <ul className="space-y-2">
          {visible.map((item) => (
            <li key={item.row.account_no ?? ''}>
              <QueueCard item={item} showStatus={tab === 'callbacks'} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function QueueCard({ item, showStatus }: { item: Item; showStatus: boolean }) {
  const { row, status, newSale, callbackDue } = item
  const behind = arrearsOf(row) > 0

  return (
    <Link to={`/caller/account/${encodeURIComponent(row.account_no ?? '')}`} className="block active:opacity-80">
      <Card className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-800">{row.customer_name ?? 'Unknown customer'}</p>
            <p className="text-xs text-slate-500">{row.account_no}</p>
          </div>
                    <div className="flex flex-col items-end gap-1">
            {callbackDue && <Badge tone="blue">Callback due {formatDateTime(row.next_callback_at)}</Badge>}
            {showStatus && <Badge>{STATUS_LABELS[status]}</Badge>}
            <RepoTag state={row.repo_state} />
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          {newSale ? (
            <>
              <span className="font-semibold text-slate-700">New sale</span>
              <span className="text-slate-500">
                {row.first_installment_due ? `First installment on ${shortDate(row.first_installment_due)}` : ''}
              </span>
            </>
          ) : behind ? (
            <>
              <span className="font-semibold text-red-600">Behind {formatPKR(row.arrears)}</span>
              <span className="text-slate-500">
                {row.next_due_date ? `Unpaid since ${shortDate(row.next_due_date)}` : ''}
              </span>
            </>
          ) : status === 'paid' ? (
            <>
              <span className="font-semibold text-emerald-700">Paid this month</span>
              <span className="text-slate-500">Next due {formatDate(row.next_due_date)}</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-700">Installment {formatPKR(row.installment_amount)}</span>
              <span className="text-slate-500">Due {formatDate(row.next_due_date)}</span>
            </>
          )}
        </div>

        {row.last_outcome && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Badge>{OUTCOME_LABELS[row.last_outcome] ?? row.last_outcome}</Badge>
            <span>{formatDateTime(row.last_call_at)}</span>
          </div>
        )}
      </Card>
    </Link>
  )
}
/** Repo tag on queue cards (manual section 6, Y1e). Confirmed repos never reach the queue. */
function RepoTag({ state }: { state: string | null }) {
  if (state === 'potential' || state === 'forwarded') {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
        Potential repo, waiting for admin
      </span>
    )
  }
  if (state === 'rejected') {
    return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">Repo rejected</span>
  }
  return null
}