import { useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { useNavigate } from 'react-router'
import { Button, Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { clearPendingCall, type PendingCall } from './pendingCall'
import { logCustomerCall } from '../outcomes/outcomesApi'
import { logGuarantorCall } from '../contacts/guarantorsApi'

// "Call not logged yet" banner on the queue.
// M7c (Maaz, manual 5.13): "Didn't connect" replaces Dismiss. It saves the pending call as No answer
// (with its number and Call time), so a call can't be dropped without a result.
export function PendingCallBanner({ call, onDismiss }: { call: PendingCall; onDismiss: () => void }) {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function didntConnect() {
    setSaving(true)
    setError(null)
    try {
      if (call.guarantorId != null) {
        await logGuarantorCall({
          accountNo: call.accountNo,
          callerId: call.userId,
          guarantorId: call.guarantorId,
          outcome: 'no_answer',
          note: null,
          phoneDialed: call.phoneDialed,
          callStartedAt: call.callStartedAt,
        })
      } else {
        await logCustomerCall({
          accountNo: call.accountNo,
          callerId: call.userId,
          outcome: 'no_answer',
          note: null,
          promisedAt: null,
          phoneDialed: call.phoneDialed,
          callStartedAt: call.callStartedAt,
        })
      }
      clearPendingCall()
      onDismiss()
    } catch (e) {
      setError(friendlyError(e, 'Could not save. Open the customer and save the result there.', SLOW_SAVE_MESSAGE))
      setSaving(false)
    }
  }

  return (
    <Card className="space-y-3 border-l-4 border-amber-500 bg-amber-50">
      <div>
        <p className="font-semibold text-amber-900">Call not logged yet</p>
        <p className="text-sm text-amber-800">
          {call.customerName ?? call.accountNo}
          {call.guarantorName ? ` (guarantor ${call.guarantorName})` : ''} · {call.phoneDialed} ·{' '}
          {formatDateTime(call.callStartedAt)}
        </p>
        <p className="text-xs text-amber-800">Save its result before calling another customer.</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => navigate(`/caller/account/${encodeURIComponent(call.accountNo)}`)}>
          Open customer
        </Button>
        <Button variant="secondary" disabled={saving} onClick={() => void didntConnect()}>
          {saving ? 'Saving…' : "Didn't connect"}
        </Button>
      </div>
    </Card>
  )
}
