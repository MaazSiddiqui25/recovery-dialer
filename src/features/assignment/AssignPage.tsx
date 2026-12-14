// M2b (Maaz): admin screen to give accounts to callers and switch callers on/off.
// Filter the list, tick accounts, pick a caller, press Assign.

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import {
  assignAccounts,
  callerLabel,
  loadAccounts,
  loadCallers,
  setCallerActive,
  unassignAccounts,
} from './assignmentApi'
import type { AccountRow, Caller } from './assignmentApi'
import {
  datesOfMonth,
  dueDay,
  hasInstallmentThisMonth,
  isDueOn,
  isPaidThisMonth,
  karachiToday,
  monthStatus,
  ordinal,
  shortDate,
} from '../../shared/lib/dueDates'
import { AddCallerForm } from './AddCallerForm'

type OwnerFilter = 'all' | 'unassigned' | string // string = a caller id
// URL ?status= values (manual 5.1 / 5.9). due_today / unpaid / due_later / paid follow monthStatus,
// the same rule as the callers' tabs; new sales are kept apart; not_paid = everyone due this month who hasn't paid.
const STATUSES = ['all', 'behind', 'due_today', 'unpaid', 'due_later', 'paid', 'new_sales', 'not_paid', 'due_on'] as const
type StatusFilter = (typeof STATUSES)[number]

function parseStatus(v: string | null): StatusFilter {
  return (STATUSES as readonly string[]).includes(v ?? '') ? (v as StatusFilter) : 'all'
}

/** Not paid yet: has an installment this month that is not paid yet (includes customers behind). */
function isUnpaidThisMonth(a: AccountRow, today: string): boolean {
  return hasInstallmentThisMonth(a, today) && !isPaidThisMonth(a, today)
}

/** New sale that starts paying in a later month (no installment this month yet). */
function startsLater(a: AccountRow, today: string): boolean {
  return !hasInstallmentThisMonth(a, today)
}

const money = (n: number | null) => (n === null ? '–' : `Rs ${Math.round(n).toLocaleString('en-PK')}`)
const SHOW_LIMIT = 1000 // rows drawn at once; filter to narrow down

export function AssignPage() {
  const [accounts, setAccounts] = useState<AccountRow[]>([])
  const [callers, setCallers] = useState<Caller[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  // filters
  const [search, setSearch] = useState('')
  const [branch, setBranch] = useState('all')
  // status and caller filters live in the URL (?status=…&owner=unassigned|<username>), so dashboard links work
  const [searchParams, setSearchParams] = useSearchParams()
  const status = parseStatus(searchParams.get('status'))
  const ownerParam = searchParams.get('owner')
  const today = karachiToday()
  const [dueDate, setDueDate] = useState(today)

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [targetCaller, setTargetCaller] = useState('')

  async function reload() {
    setError(null)
    try {
      const [a, c] = await Promise.all([loadAccounts(), loadCallers()])
      setAccounts(a)
      setCallers(c)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    reload()
  }, [])

  const callerById = useMemo(() => new Map(callers.map((c) => [c.id, c])), [callers])
  const owner: OwnerFilter =
    ownerParam === 'unassigned'
      ? 'unassigned'
      : (callers.find((c) => c.username === ownerParam)?.id ?? 'all')

  function updateParams(changes: Record<string, string | null>) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k)
          else next.set(k, v)
        }
        return next
      },
      { replace: true },
    )
  }
  function setStatus(s: StatusFilter) {
    updateParams({ status: s === 'all' ? null : s })
  }
  function setOwner(o: OwnerFilter) {
    updateParams({ owner: o === 'all' ? null : o === 'unassigned' ? 'unassigned' : (callerById.get(o)?.username ?? null) })
  }
  const activeCallers = callers.filter((c) => c.active)
  const branches = useMemo(
    () => [...new Set(accounts.map((a) => a.branch).filter((b): b is string => !!b))].sort(),
    [accounts],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return accounts
      .filter((a) => branch === 'all' || a.branch === branch)
      .filter((a) => (owner === 'all' ? true : owner === 'unassigned' ? !a.caller_id : a.caller_id === owner))
      .filter((a) => matchesStatus(a, status))
      .filter(
        (a) =>
          !q ||
          a.account_no.toLowerCase().includes(q) ||
          (a.customer_name ?? '').toLowerCase().includes(q) ||
          (a.phone ?? '').includes(q) ||
          (a.dealer_name ?? '').toLowerCase().includes(q),
      )
      .sort((x, y) => y.arrears - x.arrears || x.account_no.localeCompare(y.account_no))
  }, [accounts, search, branch, owner, status, dueDate, today])

  function matchesStatus(a: AccountRow, s: StatusFilter): boolean {
    // M2i: confirmed repos only appear under "All" (with a "Repo confirmed" tag), like the dashboard,
    // which leaves them out of every count; callers don't see them either.
    if (a.repo_confirmed) return s === 'all'
    if (s === 'behind') return a.arrears > 0
    if (s === 'due_on') return isDueOn(a.next_due_date, a.arrears, dueDate)
    if (s === 'paid') return isPaidThisMonth(a, today)
    if (s === 'not_paid') return isUnpaidThisMonth(a, today)
    if (s === 'new_sales') return startsLater(a, today)
    if (s === 'due_today' || s === 'unpaid' || s === 'due_later')
      return !startsLater(a, today) && monthStatus(a, today) === s
    return true
  }

  // Counts for the status buttons (follow the branch and caller filters).
  const statusCounts = useMemo(() => {
    const scope = accounts
      .filter((a) => branch === 'all' || a.branch === branch)
      .filter((a) => (owner === 'all' ? true : owner === 'unassigned' ? !a.caller_id : a.caller_id === owner))
    const n = (s: StatusFilter) => scope.filter((a) => matchesStatus(a, s)).length
    return {
      all: scope.length,
      behind: n('behind'),
      due_on: n('due_on'),
      paid: n('paid'),
      not_paid: n('not_paid'),
      new_sales: n('new_sales'),
      due_today: n('due_today'),
      unpaid: n('unpaid'),
      due_later: n('due_later'),
    } as Record<StatusFilter, number>
  }, [accounts, branch, owner, dueDate, today])

  const counts = useMemo(() => {
    const perCaller = new Map<string, { total: number; behind: number }>()
    let unassigned = 0
    for (const a of accounts) {
      if (!a.caller_id) {
        unassigned++
        continue
      }
      const c = perCaller.get(a.caller_id) ?? { total: 0, behind: 0 }
      c.total++
      if (a.arrears > 0) c.behind++
      perCaller.set(a.caller_id, c)
    }
    return { perCaller, unassigned }
  }, [accounts])

  // How many customers are due on each date of the chosen month (ignores the status filter).
  const dueByDate = useMemo(() => {
    const dates = datesOfMonth(dueDate)
    return dates.map((date) => ({
      date,
      count: accounts.filter(
        (a) =>
          (branch === 'all' || a.branch === branch) &&
          (owner === 'all' ? true : owner === 'unassigned' ? !a.caller_id : a.caller_id === owner) &&
          !a.repo_confirmed &&
          isDueOn(a.next_due_date, a.arrears, date),
      ).length,
    }))
  }, [accounts, branch, owner, dueDate])

  const allFilteredSelected = filtered.length > 0 && filtered.every((a) => selected.has(a.account_no))

  function toggle(accountNo: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(accountNo)) next.delete(accountNo)
      else next.add(accountNo)
      return next
    })
  }

  function toggleAllFiltered() {
    setSelected((prev) => {
      const next = new Set(prev)
      if (allFilteredSelected) filtered.forEach((a) => next.delete(a.account_no))
      else filtered.forEach((a) => next.add(a.account_no))
      return next
    })
  }

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const text = await action()
      setMessage(text)
      setSelected(new Set())
      await reload()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function onAssign() {
    const caller = callerById.get(targetCaller)
    if (!caller) return
    run(async () => {
      const r = await assignAccounts([...selected], caller.id)
      const parts = [`${r.assigned} assigned`, `${r.reassigned} moved from another caller`, `${r.unchanged} already theirs`]
      if (r.inactive.length) parts.push(`${r.inactive.length} skipped (no longer in OMS)`)
      if (r.not_found.length) parts.push(`${r.not_found.length} not found`)
      return `${callerLabel(caller)}: ${parts.join(', ')}.`
    })
  }

  function onUnassign() {
    if (!window.confirm(`Remove the caller from ${selected.size} account(s)?`)) return
    run(async () => `${await unassignAccounts([...selected])} account(s) unassigned.`)
  }

  function onToggleCaller(c: Caller) {
    const n = counts.perCaller.get(c.id)?.total ?? 0
    const question = c.active
      ? `Switch off ${callerLabel(c)}? Their ${n} account(s) will become unassigned and they will see nothing.`
      : `Switch ${callerLabel(c)} back on? You will need to assign accounts again.`
    if (!window.confirm(question)) return
    run(async () => {
      const unassigned = await setCallerActive(c.id, !c.active)
      return c.active
        ? `${callerLabel(c)} switched off; ${unassigned} account(s) unassigned.`
        : `${callerLabel(c)} switched on.`
    })
  }

  if (loading) {
    return (
      <div className="flex justify-center p-10">
        <Spinner className="h-8 w-8 text-emerald-600" />
      </div>
    )
  }

  return (
    <div className="space-y-4" style={{ paddingBottom: 'calc(7rem + env(safe-area-inset-bottom))' }}>
      <h1 className="text-xl font-bold text-slate-800">Assign accounts</h1>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>
      )}

      {/* ---------- Callers ---------- */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Callers</h2>
          <button type="button" className="text-sm text-slate-600 underline" onClick={() => setOwner('unassigned')}>
            {counts.unassigned} active accounts unassigned
          </button>
        </div>
        {callers.length === 0 ? (
          <p className="text-sm text-slate-500">No callers yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {callers.map((c) => {
              const n = counts.perCaller.get(c.id)
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-slate-800">{callerLabel(c)}</span>
                    <Badge tone={c.active ? 'green' : 'neutral'}>{c.active ? 'active' : 'off'}</Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      className="text-sm text-slate-600 underline"
                      onClick={() => setOwner(c.id)}
                      title="Show this caller's accounts"
                    >
                      {n?.total ?? 0} accounts · {n?.behind ?? 0} behind
                    </button>
                    <Button variant="secondary" className="min-h-9 px-3 text-sm" disabled={busy} onClick={() => onToggleCaller(c)}>
                      {c.active ? 'Switch off' : 'Switch on'}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <AddCallerForm onCreated={reload} />
      </Card>

      {/* ---------- This month ---------- */}
      <Card className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-slate-800">
            {new Date(today + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
          </h2>
          <span className="text-xs text-slate-500">follows the branch and caller filters</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <button type="button" onClick={() => setStatus('all')} className="rounded-xl bg-slate-50 p-2">
            <div className="text-2xl font-bold text-slate-800">{statusCounts.paid + statusCounts.not_paid}</div>
            <div className="text-xs text-slate-600">due this month</div>
          </button>
          <button type="button" onClick={() => setStatus('paid')} className="rounded-xl bg-emerald-50 p-2">
            <div className="text-2xl font-bold text-emerald-700">{statusCounts.paid}</div>
            <div className="text-xs text-emerald-800">
              paid
              {statusCounts.paid + statusCounts.not_paid > 0 &&
                ` (${Math.round((statusCounts.paid * 100) / (statusCounts.paid + statusCounts.not_paid))}%)`}
            </div>
          </button>
          <button type="button" onClick={() => setStatus('not_paid')} className="rounded-xl bg-red-50 p-2">
            <div className="text-2xl font-bold text-red-700">{statusCounts.not_paid}</div>
            <div className="text-xs text-red-800">not paid yet</div>
          </button>
        </div>
        {statusCounts.new_sales > 0 && (
          <button type="button" onClick={() => setStatus('new_sales')} className="text-left text-xs text-slate-500 underline">
            {statusCounts.new_sales} new sale{statusCounts.new_sales === 1 ? '' : 's'} start paying next month (not counted).
          </button>
        )}
      </Card>

      {/* ---------- Filters ---------- */}
      <Card className="grid gap-3 sm:grid-cols-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search account, name, phone, dealer"
          className="min-h-11 rounded-xl border border-slate-300 px-3 sm:col-span-2"
        />
        <select value={branch} onChange={(e) => setBranch(e.target.value)} className="min-h-11 rounded-xl border border-slate-300 px-2">
          <option value="all">All branches</option>
          {branches.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
        <select value={owner} onChange={(e) => setOwner(e.target.value)} className="min-h-11 rounded-xl border border-slate-300 px-2">
          <option value="all">Any caller</option>
          <option value="unassigned">Unassigned ({counts.unassigned})</option>
          {callers.map((c) => (
            <option key={c.id} value={c.id}>
              {callerLabel(c)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-4">
          {(
            [
              ['all', 'All customers'],
              ['behind', 'Behind on payments'],
              ['due_today', 'Due today'],
              ['unpaid', 'Unpaid'],
              ['due_later', 'Due later'],
              ['paid', 'Paid this month'],
              ['new_sales', 'New sales'],
              ['not_paid', 'Not paid yet'],
              ['due_on', 'Due on a date'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={`min-h-10 rounded-full border px-4 text-sm ${
                status === value ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {label} ({statusCounts[value]})
            </button>
          ))}
          {status === 'due_on' && (
            <input
              type="date"
              value={dueDate}
              onChange={(e) => e.target.value && setDueDate(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 px-2 text-sm"
            />
          )}
        </div>
        {status === 'due_on' && (
          <div className="sm:col-span-4">
            <p className="mb-1 text-xs text-slate-500">
              Customers still owing, by due date ({new Date(dueDate + 'T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}). Tap a day.
            </p>
            <div className="grid grid-cols-7 gap-1">
              {dueByDate.map(({ date, count }) => (
                <button
                  key={date}
                  type="button"
                  onClick={() => setDueDate(date)}
                  className={`rounded-lg border p-1 text-center text-xs ${
                    date === dueDate
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : date === today
                        ? 'border-amber-400 bg-amber-50 text-slate-800'
                        : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  <div className="font-semibold">{Number(date.slice(8, 10))}</div>
                  <div className={date === dueDate ? 'text-white' : count ? 'text-slate-600' : 'text-slate-300'}>{count}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {/* ---------- Account list ---------- */}
      <Card className="overflow-x-auto p-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 px-3 py-2">
          <p className="font-semibold text-slate-800">
            {filtered.length} account{filtered.length === 1 ? '' : 's'}
            {status === 'due_on' && ` due on ${shortDate(dueDate)}`}
            {status === 'behind' && ' behind on payments'}
            {status === 'paid' && ' paid this month'}
            {status === 'not_paid' && ' not paid yet this month'}
            {status === 'due_today' && ' due today'}
            {status === 'unpaid' && ' unpaid (due day passed)'}
            {status === 'due_later' && ' due later this month'}
            {status === 'new_sales' && ' new sales (first installment next month)'}
          </p>
          <p className="text-sm text-slate-500">
            Total arrears {money(filtered.reduce((sum, a) => sum + a.arrears, 0))}
          </p>
        </div>
        {filtered.length === 0 ? (
          <EmptyState title="No accounts match" message="Change the filters above." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="p-2">
                  <input type="checkbox" checked={allFilteredSelected} onChange={toggleAllFiltered} title="Select all shown" />
                </th>
                <th className="p-2 text-right">#</th>
                <th className="p-2">Account</th>
                <th className="p-2">Customer</th>
                <th className="p-2">Branch</th>
                <th className="p-2 text-right">Arrears</th>
                <th className="p-2">Due day</th>
                <th className="p-2">Unpaid since / next due</th>
                <th className="p-2">Caller</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, SHOW_LIMIT).map((a, i) => {
                const c = a.caller_id ? callerById.get(a.caller_id) : undefined
                return (
                  <tr
                    key={a.account_no}
                    className={`cursor-pointer ${selected.has(a.account_no) ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}
                    onClick={() => toggle(a.account_no)}
                  >
                    <td className="p-2">
                      <input type="checkbox" checked={selected.has(a.account_no)} readOnly />
                    </td>
                    <td className="p-2 text-right text-xs text-slate-400">{i + 1}</td>
                    <td className="p-2 font-mono text-xs">{a.account_no}</td>
                    <td className="p-2">
                      <div className="text-slate-800">{a.customer_name ?? '–'}</div>
                      <div className="text-xs text-slate-500">{a.dealer_name ?? ''}</div>
                      {a.repo_confirmed && (
                        <div className="mt-1">
                          <Badge>Repo confirmed</Badge>
                        </div>
                      )}
                    </td>
                    <td className="p-2">{a.branch ?? '–'}</td>
                    <td className={`p-2 text-right ${a.arrears > 0 ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                      {money(a.arrears)}
                    </td>
                    <td className="p-2">{dueDay(a.next_due_date) ? ordinal(dueDay(a.next_due_date)!) : '–'}</td>
                    <td className="p-2">
                      {!a.next_due_date ? (
                        '–'
                      ) : a.arrears > 0 || a.next_due_date < today ? (
                        <span className="text-red-700">since {shortDate(a.next_due_date)}</span>
                      ) : (
                        <span className="text-slate-600">next {shortDate(a.next_due_date)}</span>
                      )}
                      {isDueOn(a.next_due_date, a.arrears, today) && (
                        <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800">today</span>
                      )}
                    </td>
                    <td className="p-2">
                      {c ? (
                        <Badge tone={c.active ? 'blue' : 'neutral'}>{c.username}</Badge>
                      ) : (
                        <span className="text-xs text-slate-400">unassigned</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="border-t border-slate-100 p-2 text-xs text-slate-500">
          {filtered.length} account(s) match.
          {filtered.length > SHOW_LIMIT && ` Showing the first ${SHOW_LIMIT}; "select all" still selects all ${filtered.length}.`}
        </p>
      </Card>

      {/* ---------- Action bar ---------- */}
      <Card
        className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 shadow-lg"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        <span className="text-sm font-medium text-slate-700">{selected.size} selected</span>
        <select
          value={targetCaller}
          onChange={(e) => setTargetCaller(e.target.value)}
          className="min-h-11 rounded-xl border border-slate-300 px-2"
        >
          <option value="">Choose caller…</option>
          {activeCallers.map((c) => (
            <option key={c.id} value={c.id}>
              {callerLabel(c)}
            </option>
          ))}
        </select>
        <Button disabled={busy || selected.size === 0 || !targetCaller} loading={busy} onClick={onAssign}>
          Assign
        </Button>
        <Button variant="secondary" disabled={busy || selected.size === 0} onClick={onUnassign}>
          Unassign
        </Button>
        {selected.size > 0 && (
          <button className="text-sm text-slate-500 underline" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        )}
      </Card>
    </div>
  )
}