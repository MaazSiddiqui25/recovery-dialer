// M7a (Maaz): Checks page /admin/checks (manual 5.13). Read-only lists that make fake or skipped
// calls easy to spot. Tabs: Too quick · Not called · Stuck · Paid not seen · Spot-checks (M7b).

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Badge, Button, Card, Spinner } from '../../shared/components'
import { karachiToday, shortDate } from '../../shared/lib/dueDates'
import { contactLabel, fmtDate, fmtDateTime, outcomeLabel } from '../../shared/lib/callLabels'
import {
  NOT_CALLED_DAYS,
  PAID_UPLOADS_NEEDED,
  QUICK_SECONDS,
  STUCK_CALLS,
  STUCK_WINDOW_DAYS,
  loadChecks,
} from './checksApi'
import type { ChecksData, PaidState } from './checksApi'
import { SpotChecksTab } from './SpotChecksTab'

type Tab = 'quick' | 'not_called' | 'stuck' | 'paid_unseen' | 'spot'
const TABS: { key: Tab; label: string; range: boolean }[] = [
  { key: 'quick', label: 'Too quick', range: true },
  { key: 'not_called', label: `Not called ${NOT_CALLED_DAYS}+ days`, range: false },
  { key: 'stuck', label: 'Stuck', range: false },
  { key: 'paid_unseen', label: 'Paid not seen', range: true },
  { key: 'spot', label: 'Spot-checks', range: true },
]

const money = (n: number | null) => (n === null ? '–' : `Rs ${Math.round(n).toLocaleString('en-PK')}`)
const customerLink = (accountNo: string) => `/admin/customers/${encodeURIComponent(accountNo)}`
const firstOfMonth = (today: string) => `${today.slice(0, 8)}01`

const STATUS_LABEL: Record<string, string> = {
  due_today: 'Due today',
  unpaid: 'Unpaid',
  due_later: 'Due later',
  paid: 'Paid',
}

const PAID_STATE: Record<PaidState, { label: string; tone: 'red' | 'amber' | 'green' | 'neutral' }> = {
  not_seen: { label: 'Not seen in OMS', tone: 'red' },
  waiting: { label: 'Waiting for uploads', tone: 'amber' },
  cant_check: { label: "Can't check", tone: 'neutral' },
  seen: { label: 'Payment seen', tone: 'green' },
}

export function ChecksPage() {
  const today = karachiToday()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'quick') as Tab
  const callerName = params.get('caller') ?? ''
  const [from, setFrom] = useState(firstOfMonth(today))
  const [to, setTo] = useState(today)
  const [data, setData] = useState<ChecksData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const badRange = !from || !to || from > to

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const load = useCallback(async () => {
    if (!from || !to || from > to) return
    setLoading(true)
    setError(null)
    try {
      setData(await loadChecks(from, to))
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [from, to])

  useEffect(() => {
    void load()
  }, [load])

  const callers = data?.callers ?? []
  const nameOf = useMemo(() => new Map(callers.map((c) => [c.id, c.full_name || c.username])), [callers])
  const callerId = callers.find((c) => c.username === callerName)?.id ?? null
  const mine = <T extends { caller_id: string }>(rows: T[]) => (callerId ? rows.filter((r) => r.caller_id === callerId) : rows)

  const lists = data && {
    quick: mine(data.quick),
    not_called: mine(data.notCalled),
    stuck: mine(data.stuck),
    paid_unseen: mine(data.paid),
    spot: mine(data.spot),
  }
  const counts: Record<Tab, number> = {
    quick: lists?.quick.length ?? 0,
    not_called: lists?.not_called.length ?? 0,
    stuck: lists?.stuck.length ?? 0,
    paid_unseen: lists?.paid_unseen.filter((r) => r.state === 'not_seen').length ?? 0,
    spot: lists?.spot.filter((r) => !r.result).length ?? 0,
  }
  const isRange = TABS.find((t) => t.key === tab)!.range

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-800">Checks</h1>
        <Button variant="secondary" onClick={() => void load()} disabled={loading || badRange}>
          Refresh
        </Button>
      </div>

      <Card className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setParam('tab', t.key)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                tab === t.key ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
              }`}
            >
              {t.label} {data && <span className="opacity-80">({counts[t.key]})</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="text-slate-600">Caller</span>
            <select
              value={callerName}
              onChange={(e) => setParam('caller', e.target.value)}
              className="mt-1 block min-h-12 rounded-xl border border-slate-300 bg-white px-3"
            >
              <option value="">All callers</option>
              {callers.map((c) => (
                <option key={c.id} value={c.username}>
                  {c.full_name || c.username}
                  {c.active ? '' : ' (switched off)'}
                </option>
              ))}
            </select>
          </label>
          {isRange && (
            <>
              <label className="block text-sm">
                <span className="text-slate-600">From</span>
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                  className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-600">To</span>
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => setTo(e.target.value)}
                  className="mt-1 block min-h-12 rounded-xl border border-slate-300 px-3"
                />
              </label>
            </>
          )}
        </div>
        {badRange && <p className="text-sm text-red-600">"From" must be on or before "To".</p>}
        <p className="text-xs text-slate-500">{EXPLAIN[tab]}</p>
      </Card>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card className="overflow-x-auto p-0">
        {loading || !lists ? (
          <p className="flex items-center gap-2 p-4 text-sm text-slate-500">
            <Spinner /> Checking the calls…
          </p>
        ) : tab === 'quick' ? (
          <Table
            empty="No results saved too quickly."
            head={['Time', 'Caller', 'Customer', 'Contact', 'Result', 'Seconds', 'Note']}
            rows={lists.quick.map((r) => [
              fmtDateTime(r.logged_at),
              nameOf.get(r.caller_id) ?? '?',
              <CustomerCell key="c" no={r.account_no} name={r.customer_name} />,
              contactLabel(r),
              outcomeLabel(r),
              <span key="s" className="font-semibold text-red-700">{r.seconds} s</span>,
              r.note ?? '',
            ])}
            footer={
              data && (
                <QuickTotals
                  callers={callerId ? callers.filter((c) => c.id === callerId) : callers}
                  quick={lists.quick}
                  of={data.quickOf}
                />
              )
            }
          />
        ) : tab === 'not_called' ? (
          <Table
            empty={`Every Due today, Unpaid and behind customer was called in the last ${NOT_CALLED_DAYS} days.`}
            head={['Customer', 'Caller', 'Status', 'Arrears', 'Last call', 'Days']}
            rows={lists.not_called.map((r) => [
              <CustomerCell key="c" no={r.account_no} name={r.customer_name} />,
              nameOf.get(r.caller_id) ?? '?',
              `${STATUS_LABEL[r.status]}${r.status === 'due_later' ? ' · behind' : ''}`,
              <span key="a" className={r.arrears > 0 ? 'text-red-700' : ''}>{money(r.arrears)}</span>,
              r.last_call_at ? fmtDate(r.last_call_at) : 'Never',
              r.days === null ? '–' : String(r.days),
            ])}
          />
        ) : tab === 'stuck' ? (
          <Table
            empty="No customer is stuck."
            head={['Customer', 'Caller', 'Arrears', `Last ${STUCK_CALLS} calls`, 'Guarantor tried']}
            rows={lists.stuck.map((r) => [
              <CustomerCell key="c" no={r.account_no} name={r.customer_name} />,
              nameOf.get(r.caller_id) ?? '?',
              money(r.arrears),
              <ul key="l" className="space-y-0.5 text-xs">
                {r.calls.map((c, i) => (
                  <li key={i}>
                    {fmtDate(c.logged_at)} · {outcomeLabel(c)}
                    {c.contact_type === 'guarantor' ? ' (guarantor)' : ''}
                  </li>
                ))}
              </ul>,
              r.tried_guarantor ? 'Yes' : <span key="g" className="text-amber-700">No</span>,
            ])}
          />
        ) : tab === 'spot' ? (
          <SpotChecksTab rows={lists.spot} today={today} nameOf={nameOf} onChanged={() => void load()} />
        ) : (
          <Table
            empty="No 'Paid' results in these dates."
            head={['Time', 'Caller', 'Customer', 'Check', 'Balance before', 'Latest balance', 'Uploads after', 'Note']}
            rows={lists.paid_unseen.map((r) => [
              fmtDateTime(r.logged_at),
              nameOf.get(r.caller_id) ?? '?',
              <CustomerCell key="c" no={r.account_no} name={r.customer_name} />,
              <Badge key="b" tone={PAID_STATE[r.state].tone}>
                {PAID_STATE[r.state].label}
              </Badge>,
              money(r.before_balance),
              money(r.latest_balance),
              String(r.uploads_after),
              r.note ?? '',
            ])}
          />
        )}
      </Card>
      <p className="text-xs text-slate-500">
        One flag is not proof: a customer can end a call fast, or pay late. Look for a pattern over several days.
        Balances are only as fresh as the last OMS upload (today is {shortDate(today)}).
      </p>
    </div>
  )
}

const EXPLAIN: Record<Tab, string> = {
  quick: `Talked results (promised, paid, other, and guarantor answers) saved less than ${QUICK_SECONDS} seconds after tapping Call. The time includes dialing and ringing, so a real conversation can't fit. No answer, blocked and wrong number are left out.`,
  not_called: `Due today, Unpaid and behind customers (assigned now) whose last customer or guarantor call, by anyone, was ${NOT_CALLED_DAYS} or more days ago, or never. Paid customers, new sales and customers not behind are left out. Shows who holds them now.`,
  stuck: `Customers (not paid) whose last ${STUCK_CALLS} calls in the last ${STUCK_WINDOW_DAYS} days were all no answer, blocked or wrong number. Try a guarantor, plan a field visit, or give the customer to another caller on the customer page.`,
  spot: 'Spot-checks: a few random calls per caller for a day. Call the customer and record what they say. The count on the tab is how many are left to check (older unchecked days stay listed).',
  paid_unseen: `Every "Paid" result in these dates, checked against the OMS uploads: "Not seen" = ${PAID_UPLOADS_NEEDED} uploads after the call and the balance didn't go down. Only works if the export is uploaded every day. The count on the tab is "Not seen" only.`,
}

function CustomerCell({ no, name }: { no: string; name: string | null }) {
  return (
    <Link to={customerLink(no)} className="text-emerald-800 underline decoration-emerald-200">
      {name || 'Unknown customer'}
      <span className="block text-xs text-slate-500 no-underline">{no}</span>
    </Link>
  )
}

function Table({ head, rows, empty, footer }: { head: string[]; rows: ReactNode[][]; empty: string; footer?: ReactNode }) {
  if (rows.length === 0)
    return (
      <div>
        <p className="p-4 text-sm text-slate-500">{empty}</p>
        {footer}
      </div>
    )
  return (
    <div>
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-slate-100 align-top">
              {cells.map((c, j) => (
                <td key={j} className="px-3 py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {footer}
    </div>
  )
}

function QuickTotals({
  callers,
  quick,
  of,
}: {
  callers: { id: string; username: string; full_name: string | null }[]
  quick: { caller_id: string }[]
  of: Map<string, number>
}) {
  const shown = callers.filter((c) => (of.get(c.id) ?? 0) > 0)
  if (shown.length === 0) return null
  return (
    <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-600">
      {shown
        .map((c) => `${c.full_name || c.username}: ${quick.filter((q) => q.caller_id === c.id).length} of ${of.get(c.id)}`)
        .join(' · ')}
    </p>
  )
}
