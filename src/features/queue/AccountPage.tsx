import { useCallback, useEffect, useState } from 'react'
import { RetryBox } from '../../shared/components/RetryBox'
import { friendlyError } from '../../shared/lib/requestErrors'
import { modelName } from '../../shared/lib/productName'
import { Link, useParams } from 'react-router'
import { Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatPKR } from '../../shared/lib/format'
import { fetchAccount, type Account } from './accountApi'
import { CallHistory } from './CallHistory'
import { clearPendingCall, getPendingCall, savePendingCall, type PendingCall } from './pendingCall'
import { OutcomePanel } from '../outcomes/OutcomePanel'
import { useAuth } from '../../shared/lib/authContext'
import { RepoClaimButton } from '../repo/RepoClaimButton'
import { PhoneNumbers } from '../contacts/PhoneNumbers'
import { Guarantors } from '../contacts/Guarantors'
import { GuarantorOutcomePanel } from '../contacts/GuarantorOutcomePanel'
import type { Guarantor } from '../contacts/guarantorsApi'
import {
  FALLBACK_GUARANTOR,
  FALLBACK_REMINDER,
  WHATSAPP_GUARANTOR,
  WHATSAPP_REMINDER,
  fetchTemplate,
  fillTemplate,
  logWhatsAppOpened,
  reminderValues,
  whatsappLink,
} from '../contacts/whatsapp'

export function AccountPage() {
  const { accountNo = '' } = useParams()
  const [account, setAccount] = useState<Account | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [pending, setPending] = useState<PendingCall | null>(() => getPendingCall(userId))
  // Bumped after a new call (outcome or repo claim) so the call history reloads.
  const [historyKey, setHistoryKey] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setAccount(await fetchAccount(accountNo))
    } catch (e) {
      setError(friendlyError(e, 'Could not load this customer.'))
    } finally {
      setLoading(false)
    }
  }, [accountNo])

  useEffect(() => {
    void load()
  }, [load])

  // M7c: re-read the pending call when another customer's card opens in the same screen.
  useEffect(() => {
    setPending(getPendingCall(userId))
  }, [accountNo, userId])

  
  // Y3c: WhatsApp reminder text, loaded once; the built-in text is used if it can't be loaded.
  const [reminder, setReminder] = useState(FALLBACK_REMINDER)
  const [guarantorText, setGuarantorText] = useState(FALLBACK_GUARANTOR) // M9
  useEffect(() => {
    fetchTemplate(WHATSAPP_REMINDER)
      .then((t) => {
        if (t?.body) setReminder(t.body)
      })
      .catch(() => {})
    fetchTemplate(WHATSAPP_GUARANTOR)
      .then((t) => {
        if (t?.body) setGuarantorText(t.body)
      })
      .catch(() => {})
  }, [])

  // Save the pending call BEFORE the dialer opens (the tel: link opens it right after).
  function startCall(phone: string, guarantor?: Guarantor) {
    if (!userId) return
    const call: PendingCall = {
      userId,
      accountNo,
      customerName: account?.customer_name ?? null,
      phoneDialed: phone,
      callStartedAt: new Date().toISOString(),
      guarantorId: guarantor?.id ?? null,
      guarantorName: guarantor?.name ?? null,
    }
    savePendingCall(call)
    setPending(call)
  }

  const pendingHere = pending?.accountNo === accountNo ? pending : null
  // M7c (Maaz, manual 5.13): while another customer's call has no result, Call is locked here.
  const lockedBy = pending && pending.accountNo !== accountNo ? pending : null

  function afterOutcome() {
    clearPendingCall()
    setPending(null)
    setHistoryKey((k) => k + 1)
  }

  return (
       <div className="mx-auto max-w-2xl space-y-4">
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
          <RetryBox title="Couldn't load this customer" message={error} onRetry={() => void load()} />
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
              {modelName(account.product_name) && (
                <p className="mt-1 text-base font-semibold text-slate-700">📱 {modelName(account.product_name)}</p>
              )}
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

          {pendingHere && userId && pendingHere.guarantorId == null && (
            <OutcomePanel
              accountNo={accountNo}
              callerId={userId}
              call={pendingHere}
              onSaved={afterOutcome}
            />
          )}

          {pendingHere && userId && pendingHere.guarantorId != null && (
            <GuarantorOutcomePanel
              accountNo={accountNo}
              callerId={userId}
              call={{ ...pendingHere, guarantorId: pendingHere.guarantorId, guarantorName: pendingHere.guarantorName ?? null }}
              onSaved={afterOutcome}
            />
          )}

          {lockedBy && (
            <Card className="space-y-1 border-l-4 border-amber-500 bg-amber-50">
              <p className="font-semibold text-amber-900">
                Save the result of your call to {lockedBy.customerName ?? lockedBy.accountNo} first
              </p>
              <p className="text-sm text-amber-800">Calls are locked until that call has a result.</p>
              <Link
                to={`/caller/account/${encodeURIComponent(lockedBy.accountNo)}`}
                className="inline-block text-sm font-semibold text-emerald-700 underline"
              >
                Open {lockedBy.customerName ?? lockedBy.accountNo}
              </Link>
            </Card>
          )}

          <PhoneNumbers
            locked={!!lockedBy}
            accountNo={accountNo}
            omsPhones={[account.phone, account.phone2]}
            onCall={startCall}
            whatsAppHref={(p) => whatsappLink(p, fillTemplate(reminder, reminderValues(account)))}
            onWhatsApp={(p) => {
              if (!userId) return
              logWhatsAppOpened(accountNo, userId, p)
                .then(() => setHistoryKey((k) => k + 1))
                .catch(() => {})
            }}
          />

          <Guarantors
            accountNo={accountNo}
            onCall={startCall}
            locked={!!lockedBy}
            whatsAppHref={(g) => whatsappLink(g.phone, fillTemplate(guarantorText, { ...reminderValues(account), guarantor: g.name }))}
            onWhatsApp={(g) => {
              if (!userId) return
              logWhatsAppOpened(accountNo, userId, g.phone, `Guarantor: ${g.name}`)
                .then(() => setHistoryKey((k) => k + 1))
                .catch(() => {})
            }}
          />

          <RepoClaimButton
            accountNo={accountNo}
            onDone={() => {
              void load()
              setHistoryKey((k) => k + 1)
            }}
          />

          <CallHistory accountNo={accountNo} currentUserId={userId} refreshKey={historyKey} />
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