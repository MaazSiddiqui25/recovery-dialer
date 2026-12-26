import { useState } from 'react'
import { Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { OUTCOME_LABELS } from '../queue/label'
import { cachedQueueRow } from '../queue/queueCache'
import { removeUnsent, sendUnsent, useUnsentCalls } from './unsentCalls'

// M14b (Maaz, manual 5.16): on the queue, results saved on the phone but not on the server yet.

export function UnsentBox({ userId }: { userId: string }) {
  const list = useUnsentCalls(userId)
  const [sending, setSending] = useState(false)
  const waiting = list.filter((c) => !c.refused)
  const refused = list.filter((c) => c.refused)
  if (list.length === 0) return null

  const name = (accountNo: string) => cachedQueueRow(userId, accountNo)?.customer_name ?? accountNo

  return (
    <Card className="space-y-2 border-l-4 border-sky-500 bg-sky-50">
      {waiting.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-sky-900">
            {waiting.length === 1 ? '1 result' : `${waiting.length} results`} not sent yet
            <span className="block text-xs font-normal text-sky-800">Saved on this phone; sent when the internet works.</span>
          </p>
          <button
            type="button"
            disabled={sending}
            onClick={() => {
              setSending(true)
              void sendUnsent(userId).finally(() => setSending(false))
            }}
            className="shrink-0 rounded-full bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {sending ? 'Sending…' : 'Send now'}
          </button>
        </div>
      )}
      {refused.map((c) => (
        <div key={c.clientId} className="space-y-1 border-t border-sky-200 pt-2 text-sm text-red-700 first:border-t-0 first:pt-0">
          <p>
            <span className="font-semibold">Not saved:</span> {name(c.row.account_no)} ·{' '}
            {OUTCOME_LABELS[c.row.outcome] ?? c.row.outcome} · {formatDateTime(c.savedAt)}
          </p>
          <p className="text-xs">{c.refused}</p>
          <p className="text-xs text-slate-600">Open the customer and save the result again, then remove this.</p>
          <button type="button" onClick={() => removeUnsent(userId, c.clientId)} className="text-xs font-semibold underline">
            Remove
          </button>
        </div>
      ))}
    </Card>
  )
}
