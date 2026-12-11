import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Badge, Button, Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatDateTime, formatPKR } from '../../shared/lib/format'
import { fetchAccount, fetchRecentCalls, type Account, type Call } from './accountApi'
import { OUTCOME_LABELS } from './label'
import { clearPendingCall, getPendingCall, savePendingCall, type PendingCall } from './pendingCall'
import { OutcomePanel } from '../outcomes/OutcomePanel'
import { useAuth } from '../../shared/lib/authContext'
import { RepoClaimButton } from '../repo/RepoClaimButton'

export function AccountPage() {
  const { accountNo = '' } = useParams()
  const [account, setAccount] = useState<Account | null>(null)
  const [calls, setCalls] = useState<Call[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [pending, setPending] = useState<PendingCall | null>(() => getPendingCall(userId))

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [acc, recent] = await Promise.all([fetchAccount(accountNo), fetchRecentCalls(accountNo)])
      setAccount(acc)
      setCalls(recent)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this customer.')
    } finally {
      setLoading(false)
    }
  }, [accountNo])

  useEffect(() => {
    void load()
  }, [load])

  // Save the pending call BEFORE the dialer opens (the tel: link opens it right after).
  function startCall(phone: string) {
        if (!userId) return
    const call: PendingCall = {
      userId,
      accountNo,
      customerName: account?.customer_name ?? null,
      phoneDialed: phone,
      callStartedAt: new Date().toISOString(),
    }
    savePendingCall(call)
    setPending(call)
  }

  const phones = [account?.phone, account?.phone2].filter((p): p is string => !!p)
  const pendingHere = pending?.accountNo === accountNo ? pending : null

  return (
    <div className="space-y-4">
      <Link to="/caller" className="inline-block text-sm font-medium text-emerald-700">
        ‹ Back to queue
      </Link>

      {loading && (
        <div className="flex justify-center py-12 text-emerald-600">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {!loading && error && (
        <Card>
          <EmptyState title="Couldn't load this customer" message={error} action={<Button onClick={() => void load()}>Try again</Button>} />
        </Card>
      )}

      {!loading && !error && !account && (
        <Card>
          <EmptyState title="Customer not found" message="This account doesn't exist or isn't assigned to you." />
        </Card>
      )}

      {!loading && !error && account && (
        <>
          <Card className="space-y-3">
            <div>
              <p className="text-xl font-bold text-slate-800">{account.customer_name ?? 'Unknown customer'}</p>
              <p className="text-sm text-slate-500">{account.account_no}</p>
            </div>
            <p className="text-2xl font-bold text-red-600">Behind {formatPKR(account.arrears)}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Detail label="Monthly installment" value={formatPKR(account.installment_amount)} />
              <Detail label="Remaining balance" value={formatPKR(account.remaining_balance)} />
              <Detail label="Next due" value={formatDate(account.next_due_date)} />
              <Detail label="Branch" value={account.branch ?? '—'} />
              <Detail label="Dealer" value={account.dealer_name ?? '—'} />
              <Detail label="OMS status" value={account.oms_status ?? '—'} />
            </dl>
            {account.oms_comment && <p className="rounded-lg bg-slate-50 p-2 text-sm text-slate-600">{account.oms_comment}</p>}
          </Card>

                    {pendingHere && userId && (
            <OutcomePanel
              accountNo={accountNo}
              callerId={userId}
              call={pendingHere}
              onSaved={() => {
                clearPendingCall()
                setPending(null)
                void load()
              }}
            />
          )}

          <div className="space-y-2">
            {phones.length === 0 && <p className="text-center text-sm text-slate-500">No phone number on file.</p>}
            {phones.map((p) => (
              <a
                key={p}
                href={`tel:${p}`}
                onClick={() => startCall(p)}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-lg font-bold text-white active:bg-emerald-700"
              >
                📞 Call {p}
              </a>
            ))}
          </div>

          <RepoClaimButton accountNo={accountNo} onDone={() => void load()} />

          <Card className="space-y-2">
            <p className="font-semibold text-slate-800">Recent calls</p>
            {calls.length === 0 && <p className="text-sm text-slate-500">No calls logged yet.</p>}
            {calls.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-2 border-t border-slate-100 pt-2 text-sm">
                <div>
                  <Badge>{OUTCOME_LABELS[c.outcome] ?? c.outcome}</Badge>
                  {c.note && <p className="mt-1 text-slate-600">{c.note}</p>}
                </div>
                <span className="shrink-0 text-xs text-slate-500">{formatDateTime(c.logged_at)}</span>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="font-medium text-slate-800">{value}</dd>
    </div>
  )
}