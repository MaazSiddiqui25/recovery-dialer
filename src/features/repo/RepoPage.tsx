// M3b (Maaz): admin repo page at /admin/repo (manual 5.7, section 9 M3b).
// Claims from callers: Forward (sent for confirmation outside the app), Confirm, or Reject with a reason.
// Plus "Add repo manually" for phones collected on field visits. Every step is kept in repo_events.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import {
  addRepo,
  confirmRepo,
  forwardRepo,
  loadEvents,
  loadPeople,
  loadRepoRows,
  rejectRepo,
  searchAccounts,
} from './repoApi'
import type { AccountHit, Person, RepoEvent, RepoRow, RepoState } from './repoApi'

type Tab = 'waiting' | 'confirmed' | 'rejected'
const OLD_DAYS = 3 // claims waiting longer than this are highlighted

const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})
const when = (iso: string | null) => (iso ? dateTimeFmt.format(new Date(iso)) : '–')
const money = (n: number) => `Rs ${Math.round(n).toLocaleString('en-PK')}`
const daysSince = (iso: string) => (Date.now() - new Date(iso).getTime()) / 86_400_000

const STATE_LABEL: Record<RepoState, string> = {
  potential: 'New claim',
  forwarded: 'Forwarded',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
}
const STATE_TONE: Record<RepoState, 'amber' | 'blue' | 'green' | 'neutral'> = {
  potential: 'amber',
  forwarded: 'blue',
  confirmed: 'green',
  rejected: 'neutral',
}
const EVENT_LABEL: Record<RepoEvent['event'], string> = {
  claimed: 'Claimed by caller',
  forwarded: 'Forwarded for confirmation',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  admin_added: 'Added by admin',
}

export function RepoPage() {
  const [rows, setRows] = useState<RepoRow[]>([])
  const [people, setPeople] = useState<Map<string, Person>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('waiting')
  const [open, setOpen] = useState<string | null>(null) // account_no whose details are open

  const reload = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([loadRepoRows(), loadPeople()])
      setRows(r)
      setPeople(p)
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  const name = (id: string | null) => {
    if (!id) return '–'
    const p = people.get(id)
    return p ? (p.full_name ?? p.username) : 'unknown'
  }

  const lists = useMemo(() => {
    const waiting = rows
      .filter((r) => r.state === 'potential' || r.state === 'forwarded')
      .sort((a, b) => a.set_at.localeCompare(b.set_at)) // oldest first
    const confirmed = rows
      .filter((r) => r.state === 'confirmed')
      .sort((a, b) => (b.confirmed_at ?? b.set_at).localeCompare(a.confirmed_at ?? a.set_at))
    const rejected = rows
      .filter((r) => r.state === 'rejected')
      .sort((a, b) => (b.rejected_at ?? '').localeCompare(a.rejected_at ?? ''))
    return { waiting, confirmed, rejected }
  }, [rows])

  const oldCount = lists.waiting.filter((r) => daysSince(r.set_at) > OLD_DAYS).length
  const shown = lists[tab]

  async function done(text: string) {
    setMessage(text)
    setOpen(null)
    await reload()
  }

  if (loading) {
    return (
      <div className="flex justify-center p-10">
        <Spinner className="h-8 w-8 text-emerald-600" />
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-8">
      <h1 className="text-xl font-bold text-slate-800">Repo</h1>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{message}</div>
      )}

      <AddRepoCard onAdded={(acc) => done(`${acc} added as a confirmed repo.`)} />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['waiting', `Waiting (${lists.waiting.length})`],
            ['confirmed', `Confirmed (${lists.confirmed.length})`],
            ['rejected', `Rejected (${lists.rejected.length})`],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setTab(value)
              setOpen(null)
            }}
            className={`min-h-10 rounded-full border px-4 text-sm ${
              tab === value ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
        {tab === 'waiting' && oldCount > 0 && (
          <span className="self-center text-sm font-semibold text-red-700">
            {oldCount} waiting more than {OLD_DAYS} days
          </span>
        )}
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState
            title={tab === 'waiting' ? 'No claims waiting' : tab === 'confirmed' ? 'No confirmed repos' : 'No rejected claims'}
            message={tab === 'waiting' ? 'When a caller taps "Repo claim" on a customer card, it shows up here.' : ''}
          />
        </Card>
      ) : (
        <div className="space-y-2">
          {shown.map((r) => (
            <RepoItem
              key={r.account_no}
              row={r}
              isOpen={open === r.account_no}
              onToggle={() => setOpen(open === r.account_no ? null : r.account_no)}
              name={name}
              onDone={done}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- one claim / repo

function RepoItem(props: {
  row: RepoRow
  isOpen: boolean
  onToggle: () => void
  name: (id: string | null) => string
  onDone: (message: string) => Promise<void>
}) {
  const { row: r, isOpen, name } = props
  const waiting = r.state === 'potential' || r.state === 'forwarded'
  const old = waiting && daysSince(r.set_at) > OLD_DAYS

  return (
    <Card className={`space-y-2 ${old ? 'ring-2 ring-red-300' : ''}`}>
      <button type="button" onClick={props.onToggle} className="flex w-full flex-wrap items-start justify-between gap-2 text-left">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-800">{r.customer_name ?? '–'}</span>
            <span className="font-mono text-xs text-slate-500">{r.account_no}</span>
            <Badge tone={STATE_TONE[r.state]}>{STATE_LABEL[r.state]}</Badge>
            {!r.is_active && <Badge tone="neutral">no longer in OMS</Badge>}
          </div>
          <p className="mt-1 text-sm text-slate-700">“{r.note ?? ''}”</p>
          <p className="text-xs text-slate-500">
            {waiting || r.state === 'rejected' ? 'Claimed' : 'Set'} by {name(r.set_by)} · {when(r.set_at)}
            {old && <span className="font-semibold text-red-700"> · waiting {Math.floor(daysSince(r.set_at))} days</span>}
            {r.state === 'forwarded' && <> · forwarded {when(r.forwarded_at)}</>}
            {r.state === 'confirmed' && <> · confirmed {when(r.confirmed_at)}</>}
            {r.state === 'rejected' && <> · rejected {when(r.rejected_at)}</>}
          </p>
          {r.admin_note && (
            <p className={`text-xs ${r.state === 'rejected' ? 'text-red-700' : 'text-slate-600'}`}>
              {r.state === 'rejected' ? 'Reason: ' : 'Your note: '}
              {r.admin_note}
            </p>
          )}
        </div>
        <div className="text-right text-xs text-slate-500">
          <div>{r.branch ?? ''}</div>
          <div className={r.arrears > 0 ? 'font-semibold text-red-700' : ''}>{money(r.arrears)} behind</div>
          <div>caller: {name(r.caller_id)}</div>
          <div className="mt-1 text-emerald-700 underline">{isOpen ? 'Hide' : 'Details'}</div>
        </div>
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-slate-100 pt-3">
          {waiting && <Actions row={r} onDone={props.onDone} />}
          <History accountNo={r.account_no} name={name} />
        </div>
      )}
    </Card>
  )
}

function Actions({ row, onDone }: { row: RepoRow; onDone: (message: string) => Promise<void> }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(action: () => Promise<void>, text: string) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await onDone(text)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="Note (optional for Forward / Confirm, required for Reject, e.g. shop says not returned)"
        className="w-full rounded-xl border border-slate-300 p-2 text-sm"
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {row.state === 'potential' && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => run(() => forwardRepo(row.account_no, note), `${row.account_no} forwarded for confirmation.`)}
          >
            Forward
          </Button>
        )}
        <Button
          disabled={busy}
          onClick={() => {
            if (!window.confirm(`Confirm the repo for ${row.customer_name ?? row.account_no}? The caller will no longer see this customer.`)) return
            run(() => confirmRepo(row.account_no, note), `${row.account_no} confirmed as repo.`)
          }}
        >
          Confirm repo
        </Button>
        <Button
          variant="danger"
          disabled={busy || !note.trim()}
          title={note.trim() ? '' : 'Write the reason first'}
          onClick={() => run(() => rejectRepo(row.account_no, note), `${row.account_no} rejected. The caller sees your reason.`)}
        >
          Reject
        </Button>
      </div>
    </div>
  )
}

function History({ accountNo, name }: { accountNo: string; name: (id: string | null) => string }) {
  const [events, setEvents] = useState<RepoEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadEvents(accountNo)
      .then(setEvents)
      .catch((err: Error) => setError(err.message))
  }, [accountNo])

  if (error) return <p className="text-sm text-red-700">{error}</p>
  if (!events) return <Spinner className="h-5 w-5 text-emerald-600" />

  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold text-slate-700">Repo history</h3>
      {events.length === 0 ? (
        <p className="text-sm text-slate-500">No steps recorded.</p>
      ) : (
        <ol className="space-y-1 text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-2">
              <span className="text-slate-500">{when(e.created_at)}</span>
              <span className="font-medium text-slate-800">{EVENT_LABEL[e.event]}</span>
              <span className="text-slate-500">by {name(e.actor_id)}</span>
              {e.note && <span className="text-slate-700">“{e.note}”</span>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- add repo manually

function AddRepoCard({ onAdded }: { onAdded: (accountNo: string) => Promise<void> }) {
  const [openForm, setOpenForm] = useState(false)
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<AccountHit[]>([])
  const [searching, setSearching] = useState(false)
  const [picked, setPicked] = useState<AccountHit | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // search as you type (after a short pause)
  useEffect(() => {
    if (!openForm || picked) return
    const q = query.trim()
    if (q.length < 3) {
      setHits([])
      return
    }
    const t = window.setTimeout(async () => {
      setSearching(true)
      try {
        setHits(await searchAccounts(q))
        setError(null)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => window.clearTimeout(t)
  }, [query, openForm, picked])

  function reset() {
    setQuery('')
    setHits([])
    setPicked(null)
    setNote('')
    setError(null)
  }

  async function save() {
    if (!picked) return
    setBusy(true)
    setError(null)
    try {
      await addRepo(picked.account_no, note)
      const acc = picked.account_no
      reset()
      setOpenForm(false)
      await onAdded(acc)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!openForm) {
    return (
      <Button variant="secondary" onClick={() => setOpenForm(true)}>
        + Add repo manually
      </Button>
    )
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-slate-800">Add repo manually</h2>
        <button
          type="button"
          className="text-sm text-slate-500 underline"
          onClick={() => {
            reset()
            setOpenForm(false)
          }}
        >
          Close
        </button>
      </div>
      <p className="text-xs text-slate-500">For a phone you got back yourself (e.g. on a field visit). It becomes a confirmed repo straight away.</p>

      {!picked ? (
        <>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Account number, customer name or phone (at least 3 characters)"
            className="min-h-11 w-full rounded-xl border border-slate-300 px-3"
            autoFocus
          />
          {searching && <Spinner className="h-5 w-5 text-emerald-600" />}
          {hits.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {hits.map((h) => (
                <li key={h.account_no}>
                  <button
                    type="button"
                    disabled={h.repo_state === 'confirmed'}
                    onClick={() => setPicked(h)}
                    className="flex w-full items-center justify-between gap-2 p-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50"
                  >
                    <span>
                      <span className="font-medium text-slate-800">{h.customer_name ?? '–'}</span>{' '}
                      <span className="font-mono text-xs text-slate-500">{h.account_no}</span>
                    </span>
                    <span className="text-xs text-slate-500">
                      {h.phone ?? ''} {h.branch ?? ''}
                      {h.repo_state && <> · {STATE_LABEL[h.repo_state]}</>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!searching && query.trim().length >= 3 && hits.length === 0 && (
            <p className="text-sm text-slate-500">No active account matches.</p>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2 text-sm">
            <span>
              <span className="font-medium text-slate-800">{picked.customer_name ?? '–'}</span>{' '}
              <span className="font-mono text-xs text-slate-500">{picked.account_no}</span>
              {picked.repo_state && <span className="text-xs text-slate-500"> · now: {STATE_LABEL[picked.repo_state]}</span>}
            </span>
            <button type="button" className="text-slate-500 underline" onClick={() => setPicked(null)}>
              Change
            </button>
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Note (required), e.g. phone collected on field visit, 9 Dec"
            className="w-full rounded-xl border border-slate-300 p-2 text-sm"
          />
          <Button disabled={busy || !note.trim()} loading={busy} onClick={save}>
            Add as confirmed repo
          </Button>
        </>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </Card>
  )
}