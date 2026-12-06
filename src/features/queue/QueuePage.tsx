import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatDateTime, formatPKR, todayKarachi } from '../../shared/lib/format'
import { fetchQueue, type QueueRow } from './queueApi'
import { OUTCOME_LABELS } from './label'
import { getPendingCall } from './pendingCall'
import { PendingCallBanner } from './PendingCallBanner'

function isCallbackDue(row: QueueRow) {
  return !!row.next_callback_at && new Date(row.next_callback_at).getTime() <= Date.now()
}

export function QueuePage() {
  const [pending, setPending] = useState(() => getPendingCall())
  const [rows, setRows] = useState<QueueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRows(await fetchQueue())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the queue.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const counts = useMemo(() => {
    const today = todayKarachi()
    return {
      dueToday: rows.filter((r) => r.next_due_date === today).length,
      overdue: rows.filter((r) => Number(r.arrears ?? 0) > 0).length,
      callbacks: rows.filter(isCallbackDue).length,
    }
  }, [rows])

  return (
    <div className="space-y-4">
      {pending && <PendingCallBanner call={pending} onDismiss={() => setPending(null)} />}

      {/* Summary counts */}
      <div className="grid grid-cols-3 gap-2">
        <SummaryTile label="Due today" value={counts.dueToday} />
        <SummaryTile label="Overdue" value={counts.overdue} tone="text-red-600" />
        <SummaryTile label="Callbacks" value={counts.callbacks} tone="text-blue-600" />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Your queue ({rows.length})</h2>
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

      {!loading && !error && rows.length === 0 && (
        <Card>
          <EmptyState title="Nothing to call right now" message="No accounts are behind or due today." />
        </Card>
      )}

      {!loading && !error && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.account_no ?? ''}>
              <Link
                to={`/caller/account/${encodeURIComponent(row.account_no ?? '')}`}
                className="block active:opacity-80"
              >
                <Card className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-800">{row.customer_name ?? 'Unknown customer'}</p>
                      <p className="text-xs text-slate-500">{row.account_no}</p>
                    </div>
                    {isCallbackDue(row) && <Badge tone="blue">Callback {formatDateTime(row.next_callback_at)}</Badge>}
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-red-600">Behind {formatPKR(row.arrears)}</span>
                    <span className="text-slate-500">Due {formatDate(row.next_due_date)}</span>
                  </div>
                  {row.last_outcome && (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Badge>{OUTCOME_LABELS[row.last_outcome] ?? row.last_outcome}</Badge>
                      <span>{formatDateTime(row.last_call_at)}</span>
                    </div>
                  )}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SummaryTile({ label, value, tone = 'text-slate-800' }: { label: string; value: number; tone?: string }) {
  return (
    <Card className="p-3 text-center">
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </Card>
  )
}