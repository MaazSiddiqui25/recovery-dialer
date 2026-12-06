import { useNavigate } from 'react-router'
import { Button, Card } from '../../shared/components'
import { formatDateTime } from '../../shared/lib/format'
import { clearPendingCall, type PendingCall } from './pendingCall'

export function PendingCallBanner({ call, onDismiss }: { call: PendingCall; onDismiss: () => void }) {
  const navigate = useNavigate()
  return (
    <Card className="space-y-3 border-l-4 border-amber-500 bg-amber-50">
      <div>
        <p className="font-semibold text-amber-900">Call not logged yet</p>
        <p className="text-sm text-amber-800">
          {call.customerName ?? call.accountNo} · {call.phoneDialed} · {formatDateTime(call.callStartedAt)}
        </p>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => navigate(`/caller/account/${encodeURIComponent(call.accountNo)}`)}>
          Open customer
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            clearPendingCall()
            onDismiss()
          }}
        >
          Dismiss
        </Button>
      </div>
    </Card>
  )
}