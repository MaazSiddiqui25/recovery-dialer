// M5 (Maaz): customer search box, on the dashboard (/admin) and the Reports page (manual 5.11).
// Its state is its own, so the dashboard's 60-second refresh never clears it.

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Badge, Card, Spinner } from '../../shared/components'
import { hasInstallmentThisMonth, karachiToday, monthStatus } from '../../shared/lib/dueDates'
import { formatPKR } from '../../shared/lib/format'
import { searchCustomers, SEARCH_LIMIT } from './customerApi'
import type { SearchHit, SearchResult } from './customerApi'

const DELAY_MS = 300
const MIN_CHARS = 3

type Tone = 'neutral' | 'green' | 'red' | 'amber' | 'blue'

/** Status tags of a customer: month status, "Repo confirmed", "No longer in OMS export". */
export function statusTags(
  a: Pick<SearchHit, 'is_active' | 'arrears' | 'next_due_date' | 'first_installment_due' | 'repo_state'>,
  today: string,
): { label: string; tone: Tone }[] {
  const tags: { label: string; tone: Tone }[] = []
  if (!a.is_active) tags.push({ label: 'No longer in OMS export', tone: 'neutral' })
  if (a.repo_state === 'confirmed') tags.push({ label: 'Repo confirmed', tone: 'neutral' })
  if (a.is_active && a.repo_state !== 'confirmed') {
    if (!hasInstallmentThisMonth(a, today)) tags.push({ label: 'New sale', tone: 'blue' })
    else {
      const s = monthStatus(a, today)
      if (s === 'due_today') tags.push({ label: 'Due today', tone: 'amber' })
      else if (s === 'unpaid') tags.push({ label: 'Unpaid', tone: 'red' })
      else if (s === 'due_later') tags.push({ label: 'Due later', tone: 'neutral' })
      else tags.push({ label: 'Paid', tone: 'green' })
    }
  }
  return tags
}

export function CustomerSearch() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<SearchResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastRequest = useRef(0) // answers to older searches that arrive late are ignored

  useEffect(() => {
    const q = text.trim()
    if (q.length < MIN_CHARS) {
      lastRequest.current++
      setResult(null)
      setBusy(false)
      setError(null)
      return
    }
    const id = ++lastRequest.current
    setBusy(true)
    const timer = window.setTimeout(() => {
      searchCustomers(q)
        .then((r) => {
          if (id !== lastRequest.current) return
          setResult(r)
          setError(null)
        })
        .catch((e: unknown) => {
          if (id !== lastRequest.current) return
          setError(e instanceof Error ? e.message : String(e))
        })
        .finally(() => {
          if (id === lastRequest.current) setBusy(false)
        })
    }, DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [text])

  const today = karachiToday()

  return (
    <Card className="space-y-3">
      <label className="block">
        <span className="sr-only">Search a customer</span>
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search a customer"
          className="block min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base"
        />
      </label>
      <p className="text-xs text-slate-500">
        Type part of the name, the account number or the phone. Names must contain the letters you type, so a
        different spelling won't match: type fewer letters ("tayy") or use the account number or phone.
      </p>

      {busy && (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Searching…
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!busy && result && result.hits.length === 0 && <p className="text-sm text-slate-600">No customers found.</p>}

      {result && result.hits.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl ring-1 ring-slate-200">
          {result.hits.map((h) => {
            const arrears = h.arrears ?? 0
            return (
              <li key={h.account_no}>
                <Link
                  to={`/admin/customers/${encodeURIComponent(h.account_no)}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{h.customer_name || 'Unknown customer'}</p>
                    <p className="text-sm text-slate-500">
                      {h.account_no} · {h.caller_name ?? 'Unassigned'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {statusTags(h, today).map((t) => (
                      <Badge key={t.label} tone={t.tone}>
                        {t.label}
                      </Badge>
                    ))}
                    <span className={`text-sm ${arrears > 0 ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                      {arrears > 0 ? `Behind ${formatPKR(arrears)}` : 'Not behind'}
                    </span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      {result?.more && (
        <p className="text-xs text-slate-500">Showing the first {SEARCH_LIMIT}, type more to narrow it down.</p>
      )}
    </Card>
  )
}
