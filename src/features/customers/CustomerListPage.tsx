// M10 (Maaz): customer list /admin/customer-list?owner=<username|unassigned>&status=<…>.
// Opened by tapping a number on the dashboard; every row opens the customer page (M5).
// Same counting rules as the dashboard, so the list has exactly as many customers as the number.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Card, Spinner } from '../../shared/components'
import { dueDay, karachiToday, ordinal, shortDate } from '../../shared/lib/dueDates'
import { fmtDate, outcomeLabel } from '../../shared/lib/callLabels'
import { loadCustomerList, matches } from './customerListApi'
import type { ListCaller, ListCustomer, ListGroup, ListStatus } from './customerListApi'

const STATUSES: { key: ListStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'due_today', label: 'Due today' },
  { key: 'unpaid', label: 'Unpaid' },
  { key: 'due_later', label: 'Due later' },
  { key: 'paid', label: 'Paid' },
  { key: 'new_sales', label: 'New sales' },
  { key: 'behind', label: 'Behind' },
]

const GROUP_TAG: Record<ListGroup, { label: string; tone: 'amber' | 'red' | 'neutral' | 'green' }> = {
  due_today: { label: 'Due today', tone: 'amber' },
  unpaid: { label: 'Unpaid', tone: 'red' },
  due_later: { label: 'Due later', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'green' },
  new_sales: { label: 'New sale', tone: 'neutral' },
}

const money = (n: number) => `Rs ${Math.round(n).toLocaleString('en-PK')}`

export function CustomerListPage() {
  const today = karachiToday()
  const [params, setParams] = useSearchParams()
  const ownerName = params.get('owner') ?? '' // '' = everyone, 'unassigned', or a username
  const status = (STATUSES.some((s) => s.key === params.get('status')) ? params.get('status') : 'all') as ListStatus
  const [customers, setCustomers] = useState<ListCustomer[] | null>(null)
  const [callers, setCallers] = useState<ListCaller[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setCustomers(null)
    try {
      const r = await loadCustomerList(ownerName, today)
      setCallers(r.callers)
      setCustomers(r.customers)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [ownerName, today])

  useEffect(() => {
    void load()
  }, [load])

  const nameOf = useMemo(() => new Map(callers.map((c) => [c.id, c.full_name || c.username])), [callers])
  const owner = callers.find((c) => c.username === ownerName)
  const ownerLabel = ownerName === '' ? 'All callers' : ownerName === 'unassigned' ? 'Unassigned' : (owner?.full_name || ownerName)

  const shown = useMemo(() => {
    const list = (customers ?? []).filter((c) => matches(c, status))
    return list.sort(
      (a, b) =>
        b.arrears - a.arrears ||
        (dueDay(a.next_due_date) ?? 99) - (dueDay(b.next_due_date) ?? 99) ||
        (a.customer_name ?? '').localeCompare(b.customer_name ?? ''),
    )
  }, [customers, status])

  const countOf = (s: ListStatus) => (customers ?? []).filter((c) => matches(c, s)).length
  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const assignHref = `/admin/assign?${new URLSearchParams({
    ...(ownerName ? { owner: ownerName } : {}),
    ...(status !== 'all' ? { status } : {}),
  }).toString()}`

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link to="/admin" className="text-sm text-slate-600 underline">
            ← Dashboard
          </Link>
          <h1 className="text-xl font-bold text-slate-800">
            {ownerLabel} · {STATUSES.find((s) => s.key === status)?.label}
            {customers && <span className="font-normal text-slate-500"> · {shown.length} customers</span>}
          </h1>
        </div>
        <Link to={assignHref} className="text-sm text-slate-600 underline">
          Open in Assign (to move customers)
        </Link>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setParam('status', s.key === 'all' ? '' : s.key)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                status === s.key ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {s.label} {customers && <span className="opacity-80">({countOf(s.key)})</span>}
            </button>
          ))}
        </div>
        <label className="block text-sm">
          <span className="text-slate-600">Caller</span>
          <select
            value={ownerName}
            onChange={(e) => setParam('owner', e.target.value)}
            className="mt-1 block min-h-12 rounded-xl border border-slate-300 bg-white px-3"
          >
            <option value="">All callers</option>
            <option value="unassigned">Unassigned</option>
            {callers
              .filter((c) => c.active)
              .map((c) => (
                <option key={c.id} value={c.username}>
                  {c.full_name || c.username}
                </option>
              ))}
          </select>
        </label>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-x-auto p-0">
        {!customers && !error ? (
          <p className="flex items-center gap-2 p-4 text-sm text-slate-500">
            <Spinner /> Loading customers…
          </p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">No customers here.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2 font-medium">Customer</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Behind</th>
                <th className="px-3 py-2 font-medium">Due</th>
                <th className="px-3 py-2 font-medium">Last call</th>
                <th className="px-3 py-2 font-medium">Latest promise</th>
                {ownerName === '' && <th className="px-3 py-2 font-medium">Caller</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const day = dueDay(c.next_due_date)
                return (
                  <tr key={c.account_no} className="border-t border-slate-100 align-top hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <Link
                        to={`/admin/customers/${encodeURIComponent(c.account_no)}`}
                        className="font-medium text-emerald-800 underline decoration-emerald-200"
                      >
                        {c.customer_name || 'Unknown customer'}
                      </Link>
                      <span className="block text-xs text-slate-500">{c.account_no}</span>
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={GROUP_TAG[c.group].tone}>{GROUP_TAG[c.group].label}</Badge>
                    </td>
                    <td className={`px-3 py-2 text-right ${c.arrears > 0 ? 'text-red-700' : 'text-slate-500'}`}>
                      {c.arrears > 0 ? money(c.arrears) : '–'}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {c.group === 'new_sales' && c.first_installment_due
                        ? `First ${shortDate(c.first_installment_due)}`
                        : day
                          ? ordinal(day)
                          : '–'}
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      {c.last_call ? (
                        <>
                          {fmtDate(c.last_call.logged_at)} · {outcomeLabel(c.last_call)}
                          {c.last_call.contact_type === 'guarantor' ? ' (guarantor)' : ''}
                          {c.last_call.caller_id !== c.caller_id && (
                            <span className="block text-xs text-slate-500">by {nameOf.get(c.last_call.caller_id) ?? '?'}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-amber-700">Never called</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-700">{c.last_promise_at ? fmtDate(c.last_promise_at) : '–'}</td>
                    {ownerName === '' && (
                      <td className="px-3 py-2 text-slate-700">{c.caller_id ? (nameOf.get(c.caller_id) ?? '?') : 'Unassigned'}</td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>
      <p className="text-xs text-slate-500">
        Same rules as the dashboard: active customers only, confirmed repos left out. Biggest amount behind first.
      </p>
    </div>
  )
}
