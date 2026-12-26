import { useEffect, useState } from 'react'
import { friendlyError } from '../../shared/lib/requestErrors'
import { Badge, Button, Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { fetchCalls, type Call } from './accountApi'
import { OUTCOME_LABELS } from './label'
import { CorrectCallForm } from '../outcomes/CorrectCallForm'
import { canCorrect, loadCorrections, type CallCorrection } from '../outcomes/correctionsApi'
import type { UnsentCall } from '../outcomes/unsentCalls'

// Y2b: every call for this account, newest first (manual section 6, "Call history on customer card").
// Shows "You" or "Earlier caller" (callers can't read other callers' profiles).
// M6 (Maaz, manual 5.12): the caller can correct her own customer / guarantor calls ("Correct" button);
// a corrected call shows "Corrected" and what it was before.
// M14 (Maaz, manual 5.16): the latest 20 calls and their corrections come with the customer card
// (caller_card); only "Show all calls" loads more here.

const CONTACT_LABELS: Record<string, string> = {
  customer: 'Customer',
  guarantor: 'Guarantor',
  whatsapp: 'WhatsApp',
}

export function CallHistory({
  accountNo,
  currentUserId,
  calls: latestCalls,
  hasMore: latestHasMore,
  corrections: latestCorrections,
  onChanged,
  unsent = [],
}: {
  unsent?: UnsentCall[] // M14b: results of this customer still on the phone (shown first, no Correct)
  accountNo: string
  currentUserId: string | null
  calls: Call[] // latest calls from the card, newest first
  hasMore: boolean
  corrections: Map<number, CallCorrection[]>
  onChanged: () => Promise<void> // reloads the card after a correction
}) {
  const [correctingId, setCorrectingId] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [tries, setTries] = useState(0) // tapping Show all again after an error retries
  const [all, setAll] = useState<{ calls: Call[]; corrections: Map<number, CallCorrection[]> } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // "Show all calls": load every call; again whenever the card's calls change (new result, correction).
  useEffect(() => {
    if (!showAll) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([fetchCalls(accountNo), loadCorrections(accountNo)])
      .then(([rows, fixes]) => {
        if (!cancelled) setAll({ calls: rows, corrections: fixes })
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
  }, [accountNo, showAll, latestCalls, tries])

  const calls = all ?? { calls: latestCalls, corrections: latestCorrections }
  const corrections = calls.corrections
  const visible = calls.calls
  const hasMore = !all && latestHasMore

  return (
    <Card className="space-y-2">
      <p className="font-semibold text-slate-800">Call history</p>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {unsent.length > 0 && (
        <ul>
          {unsent.map((u) => (
            <li key={u.clientId} className="space-y-1 border-t border-slate-100 py-2 text-sm">
              <div className="flex items-start justify-between gap-2">
                <Badge>{OUTCOME_LABELS[u.row.outcome] ?? u.row.outcome}</Badge>
                <span className="shrink-0 text-xs text-slate-500">{formatDateTime(u.savedAt)}</span>
              </div>
              <p className={`text-xs font-medium ${u.refused ? 'text-red-600' : 'text-sky-700'}`}>
                {u.refused ? `Not saved: ${u.refused}` : 'Sending…'}
              </p>
              {u.row.note && <p className="text-slate-700">{u.row.note}</p>}
            </li>
          ))}
        </ul>
      )}

      {visible.length === 0 && unsent.length === 0 && <p className="text-sm text-slate-500">No calls yet</p>}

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
                    void onChanged()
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
        <Button variant="secondary" className="w-full" loading={loading} onClick={() => {
          setShowAll(true)
          setTries((t) => t + 1)
        }}>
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
