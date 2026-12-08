import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatDateTime, formatPKR } from '../../shared/lib/format'
import { isDueToday, karachiToday, shortDate } from '../../shared/lib/dueDates'
import { fetchQueue, type QueueRow } from './queueApi'
import { OUTCOME_LABELS } from './label'
import { getPendingCall } from './pendingCall'
import { PendingCallBanner } from './PendingCallBanner'
import { useAuth } from '../../shared/lib/authContext'

// Tabs, groups and order follow manual section 6, "Queue order and tabs".

type TabKey = 'all' | 'behind' | 'due' | 'callbacks'

const TABS: { key: TabKey; label: string; empty: string }[] = [
  { key: 'all', label: 'All', empty: 'No accounts are assigned to you yet.' },
  { key: 'behind', label: 'Behind', empty: 'Nobody in your list is behind.' },
  { key: 'due', label: 'Due today', empty: 'Nobody in your list is due today.' },
  { key: 'callbacks', label: 'Callbacks', empty: 'No callbacks are due right now.' },
]

type Item = { row: QueueRow; group: number; dueToday: boolean; callbackDue: boolean }

const arrearsOf = (r: QueueRow) => Number(r.arrears ?? 0)
const timeOf = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.MAX_SAFE_INTEGER)
const nameOf = (r: QueueRow) => r.customer_name ?? ''

/** A callback is due once its time has passed, until any call is logged after it. */
function isCallbackDue(row: QueueRow, now: number) {
  if (!row.next_callback_at) return false
  const callbackAt = new Date(row.next_callback_at).getTime()
  if (callbackAt > now) return false
  return !row.last_call_at || new Date(row.last_call_at).getTime() < callbackAt
}

/** Order inside each group of the All list. */
function compareInGroup(a: QueueRow, b: QueueRow, group: number) {
  switch (group) {
    case 0: // callbacks due: earliest first
      return timeOf(a.next_callback_at) - timeOf(b.next_callback_at)
    case 1: // behind: biggest arrears first
      return arrearsOf(b) - arrearsOf(a)
    case 2: // due today
      return nameOf(a).localeCompare(nameOf(b))
    default: // everyone else: earliest due date first
      return (a.next_due_date ?? '9999-12-31').localeCompare(b.next_due_date ?? '9999-12-31')
  }
}

export function QueuePage() {
  const { session } = useAuth()
  const [pending, setPending] = useState(() => getPendingCall(session?.user.id))
  const [rows, setRows] = useState<QueueRow[]>([])
  const [now, setNow] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // The tab is kept in the address (?tab=behind), so Back from a customer returns to the same tab.
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : 'all'
  const selectTab = (key: TabKey) => setParams(key === 'all' ? {} : { tab: key }, { replace: true })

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
    const items: Item[] = rows.map((row) => {
      const dueToday = isDueToday(row.next_due_date, arrearsOf(row), today)
      const callbackDue = isCallbackDue(row, now)
      const group = callbackDue ? 0 : arrearsOf(row) > 0 ? 1 : dueToday ? 2 : 3
      return { row, group, dueToday, callbackDue }
    })

    const all = [...items].sort((a, b) => a.group - b.group || compareInGroup(a.row, b.row, a.group))
    const behind = items
      .filter((i) => arrearsOf(i.row) > 0)
      .sort((a, b) => arrearsOf(b.row) - arrearsOf(a.row))
    const due = items
      .filter((i) => i.dueToday)
      .sort((a, b) => arrearsOf(b.row) - arrearsOf(a.row) || nameOf(a.row).localeCompare(nameOf(b.row)))
    const callbacks = items
      .filter((i) => i.callbackDue)
      .sort((a, b) => timeOf(a.row.next_callback_at) - timeOf(b.row.next_callback_at))

    return { all, behind, due, callbacks } satisfies Record<TabKey, Item[]>
  }, [rows, now])

  const current = TABS.find((t) => t.key === tab)!
  const visible = lists[tab]

  return (
    <div className="space-y-4">
      {pending && <PendingCallBanner call={pending} onDismiss={() => setPending(null)} />}

      {/* Tabs with counts */}
      <div role="tablist" className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
        {TABS.map((t) => {
          const active = t.key === tab
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(t.key)}
              className={`rounded-lg px-1 py-2 text-center transition ${
                active ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              <span className="block text-lg font-bold leading-tight">{loading ? '–' : lists[t.key].length}</span>
              <span className="block text-xs">{t.label}</span>
            </button>
          )
        })}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">
          {current.label} ({visible.length})
        </h2>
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
              <QueueCard item={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function QueueCard({ item }: { item: Item }) {
  const { row, dueToday, callbackDue } = item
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
            {callbackDue && <Badge tone="blue">Callback {formatDateTime(row.next_callback_at)}</Badge>}
            {dueToday && <Badge>Due today</Badge>}
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          {behind ? (
            <>
              <span className="font-semibold text-red-600">Behind {formatPKR(row.arrears)}</span>
              <span className="text-slate-500">
                {row.next_due_date ? `Unpaid since ${shortDate(row.next_due_date)}` : ''}
              </span>
            </>
          ) : (
            <>
              <span className="font-semibold text-emerald-700">Up to date</span>
              <span className="text-slate-500">Next due {formatDate(row.next_due_date)}</span>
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