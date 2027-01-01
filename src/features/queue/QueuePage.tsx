import { useCallback, useEffect, useMemo, useState } from 'react'
import { RetryBox } from '../../shared/components/RetryBox'
import { friendlyError, recordAppEvent } from '../../shared/lib/requestErrors'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatDateTime, formatPKR } from '../../shared/lib/format'
import {
  dueDay,
  hasInstallmentThisMonth,
  isCarriedOver,
  karachiToday,
  monthName,
  monthStatus,
  shortDate,
  type MonthStatus,
} from '../../shared/lib/dueDates'
import { fetchQueue, type QueueRow } from './queueApi'
import { readQueueCache, writeQueueCache } from './queueCache'
import { useMonthStart } from './monthStart'
import { CarriedProgress, MonthSwitch } from './MonthSwitch'
import { UnsentBox } from '../outcomes/UnsentBox'
import { OUTCOME_LABELS } from './label'
import { getPendingCall } from './pendingCall'
import { PendingCallBanner } from './PendingCallBanner'
import { useAuth } from '../../shared/lib/authContext'
import { ReminderPrompt } from '../callbacks/ReminderPrompt'
import { DueDateButton, DueDatePanel } from './DueDateFilter'
import { datesBetween, dueDateInRange, rangeLabel, readDueRange, type DueRange } from './dueRange'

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

/** Phone numbers compared by digits only; +92 / 92 at the start counts as 0. */
function phoneDigits(v: string | null | undefined) {
  const d = (v ?? '').replace(/\D/g, '')
  return d.startsWith('92') ? '0' + d.slice(2) : d
}

/** Account numbers compared without spaces, dashes or case: "qb 10244" finds "QB-10244". */
const plain = (v: string | null | undefined) => (v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** Y1f: does this customer match the search? Name, account number, or phone (the OMS numbers). */
function matchesSearch(row: QueueRow, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if ((row.customer_name ?? '').toLowerCase().includes(q)) return true
  const qPlain = plain(q)
  if (qPlain && plain(row.account_no).includes(qPlain)) return true
  const qDigits = phoneDigits(q)
  return qDigits.length >= 3 && [row.phone, row.phone2].some((p) => phoneDigits(p).includes(qDigits))
}

/** A callback is due once its time has passed, until any call is logged after it. */
function isCallbackDue(row: QueueRow, now: number) {
  if (!row.next_callback_at) return false
  const callbackAt = new Date(row.next_callback_at).getTime()
  if (callbackAt > now) return false
  return !row.last_call_at || new Date(row.last_call_at).getTime() < callbackAt
}

export function QueuePage() {
  const { session, profile } = useAuth()
  const [pending, setPending] = useState(() => getPendingCall(session?.user.id))
  const userId = session?.user.id ?? null
  // M14: start from the phone's saved copy (shown at once), then update it from the server.
  const [cache] = useState(() => readQueueCache(userId))
  const [rows, setRows] = useState<QueueRow[]>(() => cache?.rows ?? [])
  const [savedAt, setSavedAt] = useState<string | null>(() => cache?.savedAt ?? null)
  const [now, setNow] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const hasData = savedAt !== null // a list to show: the saved copy or a fresh one
  const waiting = !hasData // nothing to show yet: dashes and a spinner

  // The tab is kept in the address (?tab=unpaid), so Back from a customer returns to the same tab.
  // Unknown or old values (Y1c's "all", "behind") fall back to Due today.
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : DEFAULT_TAB
  // Y1f: the search (?q=) and the due-date filter (?from= &to=) are kept in the address too,
  // so Back from a customer keeps them.
  const query = params.get('q') ?? ''
  const searching = query.trim() !== ''
  const dueRange = readDueRange(params.get('from'), params.get('to'))
  const filtering = searching || !!dueRange
  // M17: ?view=left shows the unpaid carried over from earlier months.
  const carried = params.get('view') === 'left'
  const [dateOpen, setDateOpen] = useState(false)
  const writeParams = (next: { tab?: TabKey; q?: string; range?: DueRange | null; carried?: boolean }) => {
    const nextTab = next.tab ?? tab
    const nextQuery = next.q ?? query
    const nextRange = next.range === undefined ? dueRange : next.range
    const out: Record<string, string> = {}
    if (next.carried ?? carried) out.view = 'left'
    if (nextTab !== DEFAULT_TAB) out.tab = nextTab
    if (nextQuery) out.q = nextQuery
    if (nextRange) {
      out.from = nextRange.from
      if (nextRange.to !== nextRange.from) out.to = nextRange.to
    }
    setParams(out, { replace: true })
  }
  const selectTab = (key: TabKey) => writeParams({ tab: key })
  const setQuery = (value: string) => writeParams({ q: value })
  const setDueRange = (range: DueRange | null) => writeParams({ range })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const started = performance.now()
      const fresh = await fetchQueue()
      recordAppEvent('queue_load', `${fresh.length} rows`, Math.round(performance.now() - started))
      setRows(fresh)
      setSavedAt(writeQueueCache(userId, fresh))
      setNow(Date.now())
    } catch (e) {
      setError(friendlyError(e, 'Could not load the queue.'))
    } finally {
      setLoading(false)
    }
  }, [userId])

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
      // Y1f: everyone, A to Z (the search looks through this list)
      all: [...items].sort((a, b) => nameOf(a.row).localeCompare(nameOf(b.row))),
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
    } satisfies Record<TabKey | 'all', Item[]>
  }, [rows, now])

  // M17: carried over, biggest arrears first. Recovered = was unpaid when the month began, isn't now.
  const monthStart = useMonthStart(userId, savedAt)
  const carriedItems = lists.all
    .filter((i) => isCarriedOver(i.row))
    .sort((a, b) => arrearsOf(b.row) - arrearsOf(a.row) || nameOf(a.row).localeCompare(nameOf(b.row)))
  const atStart = new Set(monthStart)
  const recovered = lists.all.filter((i) => atStart.has(i.row.account_no ?? '') && !isCarriedOver(i.row)).length
  const carriedAmount = carriedItems.reduce((sum, i) => sum + arrearsOf(i.row), 0)

  const current = TABS.find((t) => t.key === tab)!
  // Y1f: while searching or filtering by due date, every customer in this caller's queue that
  // matches, whatever the tab. With a due date: earliest due date first, then biggest arrears.
  const visible = (() => {
    if (!filtering) return carried ? carriedItems : lists[tab]
    const found = lists.all.filter((i) => matchesSearch(i.row, query))
    if (!dueRange) return found
    const dates = datesBetween(dueRange)
    return found
      .map((i) => ({ i, on: dueDateInRange(i.row, dates) }))
      .filter((x): x is { i: Item; on: string } => x.on !== null)
      .sort((a, b) => a.on.localeCompare(b.on) || arrearsOf(b.i.row) - arrearsOf(a.i.row))
      .map((x) => x.i)
  })()
  const listTitle = dueRange
    ? rangeLabel(dueRange)
    : searching
      ? 'Search results'
      : carried
        ? `${monthName(-1)} and older, not paid`
        : current.label
  const firstName = (profile?.full_name ?? profile?.username ?? '').trim().split(/\s+/)[0]
  const paidCount = lists.paid.length
  const behindTotal = rows.reduce((sum, r) => sum + arrearsOf(r), 0)
  const paidShare = rows.length ? Math.round((paidCount / rows.length) * 100) : 0

  return (
    <div className="space-y-4">
      {/* Greeting and this month's progress, on the green of the header */}
      <section className="-mx-4 -mt-4 rounded-b-[2rem] bg-emerald-700 px-5 pt-2 pb-6 text-white md:-mx-6 md:grid md:grid-cols-2 md:items-end md:gap-10 md:rounded-none md:px-6 md:pt-6 md:pb-8 md:shadow-[0_0_0_100vmax_var(--color-emerald-700)] md:[clip-path:inset(0_-100vmax)]">
        <div className="md:pb-2">
          <p className="text-sm text-emerald-200">{todayLabel()}</p>
          <h1 className="mt-0.5 text-2xl md:text-4xl">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
        </div>

        <div className="mt-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/10 md:mt-0 md:p-5">
          <div className="flex items-baseline justify-between">
            <p className="text-sm text-emerald-100">Paid this month</p>
            <p className="text-sm font-semibold tabular-nums">
              {waiting ? '–' : `${paidCount} of ${rows.length}`}
            </p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${waiting ? 0 : paidShare}%` }} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-emerald-200">Behind in total</p>
              <p className="font-semibold tabular-nums">{waiting ? '–' : formatPKR(behindTotal)}</p>
            </div>
            <div>
              <p className="text-emerald-200">Callbacks due</p>
              <p className="font-semibold tabular-nums">{waiting ? '–' : lists.callbacks.length}</p>
            </div>
          </div>
        </div>
      </section>

      {(pending || session) && (
        <div className="space-y-4 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 md:empty:hidden">
          {pending && <PendingCallBanner call={pending} onDismiss={() => setPending(null)} />}
          {session && <ReminderPrompt userId={session.user.id} />}
        </div>
      )}

      {session && <UnsentBox userId={session.user.id} />}

      {/* Y1f: search by name, phone number or account number, and filter by due date */}
      <div className="flex items-center gap-2 md:max-w-xl">
      <label className="relative block flex-1">
        <span className="sr-only">Search customers</span>
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          placeholder="Name, phone or account"
          className="block min-h-12 w-full rounded-full bg-white pr-12 pl-12 text-base text-slate-800 shadow-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </label>
        <DueDateButton active={!!dueRange} open={dateOpen} onClick={() => setDateOpen((o) => !o)} />
      </div>

      {dateOpen && (
        <DueDatePanel rows={rows} range={dueRange} onChange={setDueRange} onClose={() => setDateOpen(false)} />
      )}

      {dueRange && !dateOpen && (
        <div className="flex flex-wrap gap-2">
          <span className="flex items-center gap-1 rounded-full bg-emerald-100 py-1 pr-1 pl-3 text-sm font-medium text-emerald-900">
            <button type="button" onClick={() => setDateOpen(true)}>
              {rangeLabel(dueRange)}
            </button>
            <button
              type="button"
              onClick={() => setDueRange(null)}
              aria-label="Clear due date"
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-emerald-200"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </span>
        </div>
      )}

      {!filtering && (
        <MonthSwitch
          carried={carried}
          leftCount={waiting ? null : carriedItems.length}
          onChange={(value) => writeParams({ carried: value })}
        />
      )}
      {!filtering && carried && hasData && (
        <CarriedProgress recovered={recovered} left={carriedItems.length} amount={carriedAmount} />
      )}

      {/* Tabs with counts (hidden while searching, filtering by date, or on last month's list) */}
      <div role="tablist" hidden={filtering || carried} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pt-2">
        {TABS.map((t) => {
          const active = t.key === tab
          const count = waiting ? '–' : lists[t.key].length
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              ref={active ? (el) => el?.scrollIntoView({ inline: 'nearest', block: 'nearest' }) : undefined}
              onClick={() => selectTab(t.key)}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-white text-slate-700 ring-1 ring-slate-200 active:bg-slate-50'
              }`}
            >
              {t.label}
              <span
                className={`min-w-6 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                  active ? 'bg-white/20 text-white' : t.key === 'callbacks' && lists.callbacks.length > 0 ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{listTitle}</h2>
          {hasData && (
            <p className="text-xs text-slate-500">
              {visible.length} of {rows.length} customers
              {searching ? ` match “${query.trim()}”` : ''}
              {dueRange ? ' still owing' : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-emerald-600 active:bg-emerald-50 disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Refresh
        </button>
      </div>

      {hasData && (loading || error) && (
        <UpdateLine savedAt={savedAt} loading={loading} error={error} onRetry={() => void load()} />
      )}

      {waiting && loading && (
        <div className="flex justify-center py-12 text-emerald-600">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {waiting && !loading && error && (
        <Card>
          <RetryBox title="Couldn't load your queue" message={error} onRetry={() => void load()} />
        </Card>
      )}

      {hasData && visible.length === 0 && (
        <Card>
          {filtering ? (
            <EmptyState
              title="No customer found"
              message={
                dueRange && !searching
                  ? 'Nobody you call still owes on these dates.'
                  : 'Check the spelling, the number or the dates. Only customers assigned to you are searched.'
              }
              action={
                <Button variant="secondary" onClick={() => writeParams({ q: '', range: null })}>
                  Clear {searching && dueRange ? 'search and dates' : dueRange ? 'dates' : 'search'}
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="All clear"
              message={carried ? `Nothing left from ${monthName(-1)} or earlier.` : current.empty}
            />
          )}
        </Card>
      )}

      {hasData && visible.length > 0 && (
        <ul className="grid gap-2.5 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {visible.map((item) => (
            <li key={item.row.account_no ?? ''} className="h-full">
              <QueueCard item={item} showStatus={filtering || carried || tab === 'callbacks'} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: 'numeric', hour12: false }).format(new Date()))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

function todayLabel() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
}

/** Colour of the card's left edge: red behind, tan callback, green paid, sage due today, grey later. */
function accentOf(item: Item) {
  if (item.callbackDue) return 'bg-sky-500'
  if (arrearsOf(item.row) > 0) return 'bg-red-500'
  if (item.status === 'paid') return 'bg-emerald-600'
  if (item.status === 'due_today') return 'bg-amber-500'
  return 'bg-slate-300'
}

function QueueCard({ item, showStatus }: { item: Item; showStatus: boolean }) {
  const { row, status, newSale, callbackDue } = item
  const behind = arrearsOf(row) > 0
  const name = row.customer_name ?? 'Unknown customer'

  return (
    <Link
      to={`/caller/account/${encodeURIComponent(row.account_no ?? '')}`}
      className="relative block h-full overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md hover:ring-slate-300 active:scale-[0.99] active:bg-slate-50"
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${accentOf(item)}`} />
      <div className="space-y-2.5 py-3.5 pr-4 pl-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-700">
            {name.trim()[0]?.toUpperCase() ?? '?'}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900">{name}</p>
            <p className="text-xs text-slate-500 tabular-nums">{row.account_no}</p>
          </div>
          <svg viewBox="0 0 24 24" className="mt-2.5 h-4 w-4 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </div>

        {(callbackDue || showStatus || row.repo_state === 'potential' || row.repo_state === 'forwarded' || row.repo_state === 'rejected') && (
          <div className="flex flex-wrap gap-1.5">
            {callbackDue && <Badge tone="blue">Callback due {formatDateTime(row.next_callback_at)}</Badge>}
            {showStatus && <Badge>{STATUS_LABELS[status]}</Badge>}
            <RepoTag state={row.repo_state} />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-sm">
          {newSale ? (
            <>
              <span className="font-semibold text-slate-800">New sale</span>
              <span className="text-slate-500">
                {row.first_installment_due ? `First installment on ${shortDate(row.first_installment_due)}` : ''}
              </span>
            </>
          ) : behind ? (
            <>
              <span className="font-semibold text-red-600 tabular-nums">Behind {formatPKR(row.arrears)}</span>
              <span className="text-slate-500">
                {row.next_due_date ? `Unpaid since ${shortDate(row.next_due_date)}` : ''}
              </span>
            </>
          ) : status === 'paid' ? (
            <>
              <span className="font-semibold text-emerald-600">Paid this month</span>
              <span className="text-slate-500">Next due {formatDate(row.next_due_date)}</span>
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-800 tabular-nums">{formatPKR(row.installment_amount)}</span>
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
      </div>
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
/** M14: "Updated 12:41 · updating…" over the saved list, or "Couldn't update" with Retry. */
function UpdateLine({
  savedAt,
  loading,
  error,
  onRetry,
}: {
  savedAt: string | null
  loading: boolean
  error: string | null
  onRetry: () => void
}) {
  const time = savedAt ? formatDateTime(savedAt) : ''
  if (loading) return <p className="text-xs text-slate-500">Updated {time} · updating…</p>
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
      <p>
        Couldn't update. Showing the list from {time}.
        {error ? <span className="block text-xs text-amber-800">{error}</span> : null}
      </p>
      <button type="button" onClick={onRetry} className="shrink-0 font-semibold text-emerald-700 underline">
        Retry
      </button>
    </div>
  )
}
