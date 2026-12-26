import { useCallback, useEffect, useRef, useState } from 'react'
import { RetryBox } from '../../shared/components/RetryBox'
import { friendlyError } from '../../shared/lib/requestErrors'
import { modelName } from '../../shared/lib/productName'
import { Link, useParams } from 'react-router'
import { Card, EmptyState, Spinner } from '../../shared/components'
import { formatDate, formatPKR } from '../../shared/lib/format'
import type { Account } from './accountApi'
import { fetchCard, rememberedCard, type CardData } from './cardApi'
import { cachedQueueRow } from './queueCache'
import { useUnsentCalls } from '../outcomes/unsentCalls'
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
  fillTemplate,
  logWhatsAppOpened,
  reminderValues,
  whatsappLink,
} from '../contacts/whatsapp'

// M14 (Maaz, manual 5.16): the whole card comes in ONE request (caller_card). The top of the card
// shows at once from the queue's saved copy; the Call buttons appear with the card data, so a number
// marked "not in use" is never shown as callable. A customer opened before in this session shows at
// once from memory and is refreshed in the background.

export function AccountPage() {
  const { accountNo = '' } = useParams()
  const { session } = useAuth()
  const userId = session?.user.id ?? null
  const [card, setCard] = useState<CardData | null>(() => rememberedCard(userId, accountNo))
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null) // couldn't load and nothing to show
  const [stale, setStale] = useState<string | null>(null) // couldn't refresh; showing the last data
  const [pending, setPending] = useState<PendingCall | null>(() => getPendingCall(userId))
  const account = card?.account ?? null

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const fresh = await fetchCard(userId, accountNo)
      setCard(fresh)
      setNotFound(!fresh)
      setStale(null)
    } catch (e) {
      const message = friendlyError(e, 'Could not load this customer.')
      if (rememberedCard(userId, accountNo)) setStale(message)
      else setError(message)
    } finally {
      setLoading(false)
    }
  }, [userId, accountNo])

  // Another customer opened in the same screen: show what we have for it at once, then load.
  useEffect(() => {
    setCard(rememberedCard(userId, accountNo))
    setNotFound(false)
    setStale(null)
    void load()
  }, [load, userId, accountNo])

  /** After a change on the card (result, number, guarantor, repo, WhatsApp): reload it. Never throws. */
  const refresh = useCallback(async () => {
    await load()
  }, [load])

  // M14b: results of this customer still on the phone. When one gets sent, reload the card so the
  // saved row replaces the "Sending…" one.
  const unsent = useUnsentCalls(userId).filter((c) => c.row.account_no === accountNo)
  const waitingCount = unsent.filter((c) => !c.refused).length
  const lastWaiting = useRef(waitingCount)
  useEffect(() => {
    if (waitingCount < lastWaiting.current) void refresh()
    lastWaiting.current = waitingCount
  }, [waitingCount, refresh])

  // The top of the card while it loads: this session's card, else the queue's saved row.
  const top: Partial<Account> | null =
    account ?? (cachedQueueRow(userId, accountNo) as unknown as Partial<Account> | null)

  // M7c: re-read the pending call when another customer's card opens in the same screen.
  useEffect(() => {
    setPending(getPendingCall(userId))
  }, [accountNo, userId])

  // Y3c / M9: WhatsApp texts come with the card; the built-in texts are used if none is saved.
  const reminder = card?.templates.whatsapp_reminder ?? FALLBACK_REMINDER
  const guarantorText = card?.templates.whatsapp_guarantor ?? FALLBACK_GUARANTOR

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
    void refresh()
  }

  return (
       <div className="mx-auto max-w-2xl space-y-4">
      <Link to="/caller" className="inline-block text-sm font-medium text-emerald-700">
        ‹ Back to queue
      </Link>

      {notFound && !loading && (
        <Card>
          <EmptyState title="Customer not found" message="This account doesn't exist or isn't assigned to you." />
        </Card>
      )}

      {!notFound && top && (
          <Card className="space-y-3">
            <div>
              <p className="text-xl font-bold text-slate-800">{top.customer_name ?? 'Unknown customer'}</p>
              <p className="text-sm text-slate-500">{top.account_no ?? accountNo}</p>
              {modelName(top.product_name) && (
                <p className="mt-1 text-base font-semibold text-slate-700">📱 {modelName(top.product_name)}</p>
              )}
            </div>
            <p className="text-2xl font-bold text-red-600">Behind {formatPKR(top.arrears)}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Detail label="Monthly installment" value={formatPKR(top.installment_amount)} />
              <Detail label="Remaining balance" value={formatPKR(top.remaining_balance)} />
              <Detail label="Next due" value={formatDate(top.next_due_date)} />
              <Detail label="Branch" value={top.branch ?? '—'} />
              <Detail label="Dealer" value={top.dealer_name ?? '—'} />
              <Detail label="OMS status" value={top.oms_status ?? '—'} />
            </dl>
            {top.oms_comment && <p className="rounded-lg bg-slate-50 p-2 text-sm text-slate-600">{top.oms_comment}</p>}
          </Card>
      )}

      {!card && !notFound && loading && (
        <div className="flex justify-center py-8 text-emerald-600">
          <Spinner className="h-8 w-8" />
        </div>
      )}

      {!card && !notFound && !loading && error && (
        <Card>
          <RetryBox title="Couldn't load this customer" message={error} onRetry={() => void load()} />
        </Card>
      )}

      {stale && card && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
          <p>Couldn't update this card. Showing what was loaded before.</p>
          <button type="button" onClick={() => void load()} className="shrink-0 font-semibold text-emerald-700 underline">
            Retry
          </button>
        </div>
      )}

      {/* The result of a call can be saved even while the card loads or can't load. */}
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

      {card && account && (
        <>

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
            rows={card.phones}
            onChanged={refresh}
            omsPhones={[account.phone, account.phone2]}
            onCall={startCall}
            whatsAppHref={(p) => whatsappLink(p, fillTemplate(reminder, reminderValues(account)))}
            onWhatsApp={(p) => {
              if (!userId) return
              logWhatsAppOpened(accountNo, userId, p)
                .then(() => refresh())
                .catch(() => {})
            }}
          />

          <Guarantors
            accountNo={accountNo}
            guarantors={card.guarantors}
            onChanged={refresh}
            onCall={startCall}
            locked={!!lockedBy}
            whatsAppHref={(g) => whatsappLink(g.phone, fillTemplate(guarantorText, { ...reminderValues(account), guarantor: g.name }))}
            onWhatsApp={(g) => {
              if (!userId) return
              logWhatsAppOpened(accountNo, userId, g.phone, `Guarantor: ${g.name}`)
                .then(() => refresh())
                .catch(() => {})
            }}
          />

          <RepoClaimButton
            accountNo={accountNo}
            data={{ status: card.repoStatus, steps: card.repoSteps }}
            onDone={refresh}
          />

          <CallHistory
            key={accountNo}
            accountNo={accountNo}
            currentUserId={userId}
            calls={card.calls}
            hasMore={card.hasMoreCalls}
            corrections={card.corrections}
            unsent={unsent}
            onChanged={refresh}
          />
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