import { useEffect, useState } from 'react'
import { friendlyError } from '../../shared/lib/requestErrors'
import { Badge, Button, Card, Spinner } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { fetchCalls, type Call } from './accountApi'
import { OUTCOME_LABELS } from './label'
import { CorrectCallForm } from '../outcomes/CorrectCallForm'
import { canCorrect, loadCorrections, type CallCorrection } from '../outcomes/correctionsApi'

// Y2b: every call for this account, newest first (manual section 6, "Call history on customer card").
// Shows "You" or "Earlier caller" (callers can't read other callers' profiles).
// M6 (Maaz, manual 5.12): the caller can correct her own customer / guarantor calls ("Correct" button);
// a corrected call shows "Corrected" and what it was before.

const PAGE = 20

const CONTACT_LABELS: Record<string, string> = {
  customer: 'Customer',
  guarantor: 'Guarantor',
  whatsapp: 'WhatsApp',
}

export function CallHistory({
  accountNo,
  currentUserId,
  refreshKey,
}: {
  accountNo: string
  currentUserId: string | null
  refreshKey: number
}) {
  const [calls, setCalls] = useState<Call[]>([])
  const [corrections, setCorrections] = useState<Map<number, CallCorrection[]>>(new Map())
  const [correctingId, setCorrectingId] = useState<number | null>(null)
  const [reloadKey, setReloadKey] = useState(0) // bumped after a correction
  const [showAll, setShowAll] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    // One extra row tells us whether there are more than PAGE calls.
    Promise.all([fetchCalls(accountNo, showAll ? undefined : PAGE + 1), loadCorrections(accountNo)])
      .then(([rows, fixes]) => {
        if (cancelled) return
        setCalls(rows)
        setCorrections(fixes)
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyError(e, 'Could not load the call history.'))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [accountNo, showAll, refreshKey, reloadKey])

  const hasMore = !showAll && calls.length > PAGE
  const visible = showAll ? calls : calls.slice(0, PAGE)

  return (
    <Card className="space-y-2">
      <p className="font-semibold text-slate-800">Call history</p>

      {loading && calls.length === 0 && (
        <div className="flex justify-center py-4 text-emerald-600">
          <Spinner className="h-6 w-6" />
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}

      {!loading && !error && calls.length === 0 && <p className="text-sm text-slate-500">No calls yet</p>}

      {visible.length > 0 && (
        <ul>
          {visible.map((c) => (
            <li key={c.id} className="space-y-1 border-t border-slate-100 py-2 text-sm">
              <div className="flex items-start justify-between gap-2">
                <Badge>{OUTCOME_LABELS[c.outcome] ?? c.outcome}</Badge>
                <span className="shrink-0 text-xs text-slate-500">{formatDateTime(c.logged_at)}</span>
              </div>
              <p className="text-xs text-slate-500">
                {c.caller_id === currentUserId ? 'You' : 'Earlier caller'} ·{' '}
                {CONTACT_LABELS[c.contact_type] ?? c.contact_type}
                     {c.contact_type === 'guarantor' && c.phone_dialed ? ` ${c.phone_dialed}` : ''}
                {c.promised_at && (
                  <span className="font-medium text-slate-700"> · Promised for {formatDateTime(c.promised_at)}</span>
                  
                )}
                                {c.callback_at && (
                  <span className="font-medium text-sky-800"> · Call back {formatDateTime(c.callback_at)}</span>
                )}
              </p>
              {c.note && <p className="text-slate-700">{c.note}</p>}
              <Corrected fixes={corrections.get(c.id)} />
              {correctingId === c.id ? (
                <CorrectCallForm
                  call={c}
                  onCancel={() => setCorrectingId(null)}
                  onSaved={() => {
                    setCorrectingId(null)
                    setReloadKey((k) => k + 1)
                  }}
                />
              ) : (
                canCorrect(c, currentUserId) && (
                  <button
                    type="button"
                    className="text-xs font-medium text-amber-700 underline"
                    onClick={() => setCorrectingId(c.id)}
                  >
                    Correct
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <Button variant="secondary" className="w-full" onClick={() => setShowAll(true)}>
          Show all calls
        </Button>
      )}
    </Card>
  )
}

/** "Corrected · was: No answer" under a corrected call (the original result, before any correction). */
function Corrected({ fixes }: { fixes: CallCorrection[] | undefined }) {
  if (!fixes || fixes.length === 0) return null
  const first = fixes[0]
  const last = fixes[fixes.length - 1]
  return (
    <p className="text-xs text-amber-800">
      Corrected {formatDateTime(last.corrected_at)}
      {fixes.length > 1 ? ` (${fixes.length} times)` : ''} · was: {OUTCOME_LABELS[first.old_outcome] ?? first.old_outcome}
      {first.old_promised_at ? ` for ${formatDateTime(first.old_promised_at)}` : ''} · {last.reason}
    </p>
  )
}
