// M-home c (Maaz): the list behind a "Today's activity" tile on the dashboard (manual 5.9 "Today's activity lists").
// Loaded only when its tile is tapped; reloads (keeping its caller filter) when the dashboard refreshes.
// Every row opens the M5 customer page.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge, Button, Spinner } from '../../shared/components'
import { contactLabel, fmtTime, outcomeLabel, promisedFor } from '../../shared/lib/callLabels'
import { loadPromisesDue, loadTodayCalls } from './dashboardApi'
import type { Activity, DuePromise, TodayCall } from './dashboardApi'

export type ListKind = 'calls' | 'promises_made' | 'promises_due'

const TITLE: Record<ListKind, string> = {
  calls: 'Calls today',
  promises_made: 'Promises made today',
  promises_due: 'Promises due today',
}

const customerLink = (accountNo: string) => `/admin/customers/${encodeURIComponent(accountNo)}`

type Props = {
  kind: ListKind
  today: string
  callers: Activity[] // active callers (from caller_activity_today), for names and the filter
  refreshKey: number // changes when the dashboard refreshes
  onClose: () => void
}

export function TodayActivityList({ kind, today, callers, refreshKey, onClose }: Props) {
  const [calls, setCalls] = useState<TodayCall[] | null>(null)
  const [due, setDue] = useState<DuePromise[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [callerFilter, setCallerFilter] = useState('') // '' = all callers (Calls today only)
  const request = useRef(0)

  // A plain string, so a new callers array from each dashboard refresh doesn't reload the list twice.
  const callerIdsKey = callers.map((c) => c.caller_id).join(',')
  const nameOf = useMemo(
    () => new Map(callers.map((c) => [c.caller_id, c.full_name || c.username])),
    [callers],
  )

  useEffect(() => {
    const id = ++request.current
    setError(null)
    const job =
      kind === 'promises_due'
        ? loadPromisesDue(today).then((r) => {
            if (id === request.current) setDue(r)
          })
        : loadTodayCalls(today, callerIdsKey ? callerIdsKey.split(',') : []).then((r) => {
            if (id === request.current) setCalls(r)
          })
    job.catch((e: unknown) => {
      if (id === request.current) setError(e instanceof Error ? e.message : String(e))
    })
  }, [kind, today, refreshKey, callerIdsKey])

  const shownCalls = useMemo(() => {
    if (!calls) return null
    const list = kind === 'promises_made' ? calls.filter((c) => c.outcome === 'promised') : calls
    return kind === 'calls' && callerFilter ? list.filter((c) => c.caller_id === callerFilter) : list
  }, [calls, kind, callerFilter])

  const perCaller = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of calls ?? []) m.set(c.caller_id, (m.get(c.caller_id) ?? 0) + 1)
    return m
  }, [calls])

  const loading = kind === 'promises_due' ? due === null : calls === null
  const count = kind === 'promises_due' ? (due?.length ?? 0) : (shownCalls?.length ?? 0)

  return (
    <div className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-800">
          {TITLE[kind]} {!loading && <span className="font-normal text-slate-500">· {count}</span>}
        </h2>
        <Button variant="secondary" className="min-h-9 px-3 text-sm" onClick={onClose}>
          Close
        </Button>
      </div>

      {kind === 'calls' && calls && (
        <div className="flex flex-wrap gap-2">
          <FilterChip active={callerFilter === ''} onClick={() => setCallerFilter('')}>
            All callers ({calls.length})
          </FilterChip>
          {callers.map((c) => (
            <FilterChip key={c.caller_id} active={callerFilter === c.caller_id} onClick={() => setCallerFilter(c.caller_id)}>
              {c.full_name || c.username} ({perCaller.get(c.caller_id) ?? 0})
            </FilterChip>
          ))}
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading && !error && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Loading…
        </p>
      )}

      {/* Calls today / Promises made */}
      {kind !== 'promises_due' && shownCalls && (
        shownCalls.length === 0 ? (
          <p className="text-sm text-slate-500">Nothing yet today.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Time</th>
                  <th className="py-1 pr-3 font-medium">Caller</th>
                  <th className="py-1 pr-3 font-medium">Customer</th>
                  {kind === 'calls' && <th className="py-1 pr-3 font-medium">Contact</th>}
                  {kind === 'calls' && <th className="py-1 pr-3 font-medium">Result</th>}
                  {kind === 'promises_made' && <th className="py-1 pr-3 font-medium">Promised for</th>}
                  <th className="py-1 font-medium">Note</th>
                </tr>
              </thead>
              <tbody>
                {shownCalls.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap py-1 pr-3">{fmtTime(c.logged_at)}</td>
                    <td className="py-1 pr-3">{nameOf.get(c.caller_id) ?? '?'}</td>
                    <td className="py-1 pr-3">
                      <Link to={customerLink(c.account_no)} className="text-emerald-800 underline decoration-emerald-200">
                        {c.customer_name || 'Unknown customer'}
                      </Link>
                      <div className="text-xs text-slate-500">{c.account_no}</div>
                    </td>
                    {kind === 'calls' && (
                      <td className="py-1 pr-3">
                        {contactLabel(c)}
                        {c.contact_type === 'guarantor' && c.guarantor_name ? ` · ${c.guarantor_name}` : ''}
                      </td>
                    )}
                    {kind === 'calls' && <td className="py-1 pr-3">{outcomeLabel(c)}</td>}
                    {kind === 'promises_made' && <td className="whitespace-nowrap py-1 pr-3">{promisedFor(c)}</td>}
                    <td className="py-1">{c.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Promises due today */}
      {kind === 'promises_due' && due && (
        due.length === 0 ? (
          <p className="text-sm text-slate-500">No promises are due today.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {due.map((p) => (
              <li key={p.account_no}>
                <Link
                  to={customerLink(p.account_no)}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{p.customer_name || 'Unknown customer'}</p>
                    <p className="text-sm text-slate-500">
                      {p.account_no} · {p.holder_name ?? 'Unassigned'} · promised {fmtTime(p.promised_at)}
                    </p>
                  </div>
                  {p.state === 'due_not_called' && <Badge tone="red">Due, not called yet</Badge>}
                  {p.state === 'not_due_yet' && <Badge tone="amber">Due at {fmtTime(p.promised_at)}</Badge>}
                  {p.state === 'called' && p.called_at && (
                    <Badge tone="green">
                      Called at {fmtTime(p.called_at)} · {outcomeLabel({ outcome: p.called_outcome ?? '' })}
                    </Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}

function FilterChip(props: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className={`rounded-full border px-3 py-1 text-sm ${
        props.active ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
      }`}
    >
      {props.children}
    </button>
  )
}
