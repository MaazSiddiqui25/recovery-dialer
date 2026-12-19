// M5 (Maaz): admin customer page at /admin/customers/:accountNo (manual 5.11).
// Everything about one customer: details, caller (the only thing that can be changed here), phones,
// guarantors, every call with the caller's real name, repo history and payments seen in the uploads.

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { modelName } from '../../shared/lib/productName'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Badge, Button, Card, Spinner } from '../../shared/components'
import { karachiToday, shortDate } from '../../shared/lib/dueDates'
import { formatPKR } from '../../shared/lib/format'
import {
  callBackAt,
  contactLabel,
  estMinutes,
  fmtDate,
  fmtDateTime,
  outcomeLabel,
  promisedFor,
} from '../../shared/lib/callLabels'
import { loadCustomer, setCaller } from './customerApi'
import type { CustomerCorrection, CustomerData, CustomerGuarantor, CustomerSnapshot, Person } from './customerApi'
import { statusTags } from './CustomerSearch'

// Own copy of the guarantor relation words (feature folders don't import each other; manual 5.1).
const RELATION_LABEL: Record<string, string> = {
  father: 'Father',
  mother: 'Mother',
  brother: 'Brother',
  sister: 'Sister',
  spouse: 'Husband / wife',
  son: 'Son',
  relative: 'Other relative',
  friend: 'Friend',
  colleague: 'Colleague',
  other: 'Other',
}
const relationLabel = (g: Pick<CustomerGuarantor, 'relation' | 'relation_note'>) =>
  g.relation === 'other' ? g.relation_note || 'Other' : (RELATION_LABEL[g.relation] ?? g.relation)

const REPO_STATE_LABEL: Record<string, string> = {
  potential: 'Potential repo, waiting for admin',
  forwarded: 'Forwarded, waiting for confirmation',
  confirmed: 'Repo confirmed',
  rejected: 'Repo rejected',
}
const REPO_EVENT_LABEL: Record<string, string> = {
  claimed: 'Claimed by caller',
  forwarded: 'Forwarded',
  confirmed: 'Confirmed',
  rejected: 'Rejected',
  admin_added: 'Added by admin',
}

const nameOf = (people: Map<string, Person>, id: string | null | undefined) => {
  if (!id) return '?'
  const p = people.get(id)
  return p ? p.full_name || p.username : '?'
}

/** One line per step between consecutive uploads where the balance went down, newest first. */
function paymentsSeen(snaps: CustomerSnapshot[]): { from: string; to: string; drop: number }[] {
  const out: { from: string; to: string; drop: number }[] = []
  for (let i = 1; i < snaps.length; i++) {
    const a = snaps[i - 1].remaining_balance
    const b = snaps[i].remaining_balance
    if (a != null && b != null && b < a) out.push({ from: snaps[i - 1].snapshot_date, to: snaps[i].snapshot_date, drop: a - b })
  }
  return out.reverse()
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right text-slate-900">{children}</span>
    </div>
  )
}

export function CustomerPage() {
  const { accountNo = '' } = useParams()
  const [data, setData] = useState<CustomerData | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [picked, setPicked] = useState('') // '' = unassigned
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const d = await loadCustomer(accountNo)
      setNotFound(d === null)
      setData(d)
      setPicked(d?.callerId ?? '')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [accountNo])

  useEffect(() => {
    void load()
  }, [load])

  const today = karachiToday()

  const view = useMemo(() => {
    if (!data) return null
    const guarantorName = new Map(data.guarantors.map((g) => [g.id, g.name]))
    const activeCallers = [...data.people.values()].filter((p) => p.role === 'caller' && p.active)
    const lastCall = data.calls[0] ?? null
    const latestPromise = data.calls.find((c) => c.outcome === 'promised' && c.promised_at) ?? null
    return {
      guarantorName,
      activeCallers,
      lastCall,
      latestPromise,
      payments: paymentsSeen(data.snapshots),
    }
  }, [data])

  async function saveCaller() {
    if (!data) return
    const target = picked || null
    const label = target ? nameOf(data.people, target) : 'Unassigned'
    if (!window.confirm(`Change the caller of ${data.account.customer_name ?? data.account.account_no} to ${label}?`)) return
    setSaving(true)
    setSaveMsg(null)
    try {
      await setCaller(data.account.account_no, target)
      await load()
      setSaveMsg(target ? `Now assigned to ${label}.` : 'Caller removed.')
    } catch (e: unknown) {
      setSaveMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="flex justify-center p-10">
        <Spinner className="h-8 w-8 text-emerald-600" />
      </div>
    )
  }

  const back = (
    <Link to="/admin" className="text-sm text-emerald-700 underline">
      ← Back to dashboard
    </Link>
  )

  if (error) {
    return (
      <div className="space-y-3">
        {back}
        <p className="text-red-600">{error}</p>
      </div>
    )
  }
  if (notFound || !data || !view) {
    return (
      <div className="space-y-3">
        {back}
        <Card>Customer not found ({accountNo}).</Card>
      </div>
    )
  }

  const a = data.account
  const arrears = a.arrears ?? 0
  const repoConfirmed = data.repo?.state === 'confirmed'
  const tags = statusTags({ ...a, repo_state: data.repo?.state ?? null }, today)
  const callerChanged = (picked || null) !== data.callerId

  // OMS numbers (phone / phone2) plus caller-added ones; status from account_phones when it has a row.
  const phoneRow = new Map(data.phones.map((p) => [p.phone, p]))
  const omsPhones = [a.phone, a.phone2].filter((p): p is string => !!p)
  const callerPhones = data.phones.filter((p) => p.source === 'caller')

  return (
    <div className="space-y-4 pb-8">
      {back}

      <div>
        <h1 className="text-xl font-bold text-slate-900">{a.customer_name || 'Unknown customer'}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
          <span>{a.account_no}</span>
          {tags.map((t) => (
            <Badge key={t.label} tone={t.tone}>
              {t.label}
            </Badge>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <p className="mb-2 font-semibold text-slate-800">Details</p>
          <Row label="Phone model">{modelName(a.product_name) || '—'}</Row>
          <Row label="Branch">{a.branch || '—'}</Row>
          <Row label="Dealer">{a.dealer_name || '—'}</Row>
          <Row label="OMS status">{a.oms_status || '—'}</Row>
          {a.oms_comment && <Row label="OMS comment">{a.oms_comment}</Row>}
          <Row label="Installment">{a.installment_amount != null ? formatPKR(a.installment_amount) : '—'}</Row>
          <Row label="Remaining balance">{a.remaining_balance != null ? formatPKR(a.remaining_balance) : '—'}</Row>
          <Row label="Arrears">
            {arrears > 0 ? (
              <span className="font-semibold text-red-700">
                Behind {formatPKR(arrears)}
                {a.next_due_date ? ` · unpaid since ${shortDate(a.next_due_date)}` : ''}
              </span>
            ) : (
              'Not behind'
            )}
          </Row>
          <Row label="Next due">{a.next_due_date ? shortDate(a.next_due_date) : '—'}</Row>
          {a.first_installment_due && a.first_installment_due.slice(0, 7) > today.slice(0, 7) && (
            <Row label="First installment">{shortDate(a.first_installment_due)}</Row>
          )}
          <p className="mt-2 text-xs text-slate-500">
            {data.lastUploadAt ? `From the OMS upload of ${fmtDateTime(data.lastUploadAt)}.` : 'No upload yet.'}
          </p>
        </Card>

        <Card className="space-y-3">
          <p className="font-semibold text-slate-800">Caller</p>
          <p className="text-sm text-slate-700">
            Now: <span className="font-medium">{data.callerId ? nameOf(data.people, data.callerId) : 'Unassigned'}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <select
              value={picked}
              onChange={(e) => {
                setPicked(e.target.value)
                setSaveMsg(null)
              }}
              disabled={!a.is_active || saving}
              className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-white px-3 disabled:opacity-50"
            >
              <option value="">Unassigned</option>
              {view.activeCallers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name ? `${p.full_name} (${p.username})` : p.username}
                </option>
              ))}
            </select>
            <Button onClick={() => void saveCaller()} loading={saving} disabled={!a.is_active || !callerChanged}>
              Save
            </Button>
          </div>
          {!a.is_active && (
            <p className="text-xs text-slate-500">This customer is no longer in the OMS export, so the caller can't be changed.</p>
          )}
          {saveMsg && <p className="text-sm text-slate-700">{saveMsg}</p>}

          <div className="border-t border-slate-100 pt-3">
            <p className="mb-1 font-semibold text-slate-800">Phones</p>
            <ul className="space-y-1 text-sm">
              {omsPhones.map((ph) => {
                const st = phoneRow.get(ph)?.status ?? 'active'
                return (
                  <li key={`oms-${ph}`} className={st === 'not_in_use' ? 'text-slate-400' : 'text-slate-900'}>
                    {ph} <span className="text-slate-500">· From OMS</span>
                    {st === 'not_in_use' && <span className="text-slate-500"> · Not in use</span>}
                  </li>
                )
              })}
              {callerPhones.map((p) => (
                <li key={`c-${p.phone}`} className={p.status === 'not_in_use' ? 'text-slate-400' : 'text-slate-900'}>
                  {p.phone}{' '}
                  <span className="text-slate-500">
                    · Added by {nameOf(data.people, p.added_by)} on {fmtDate(p.added_at)}
                    {p.note ? ` · ${p.note}` : ''}
                    {p.status === 'not_in_use' ? ' · Not in use' : ''}
                  </span>
                </li>
              ))}
              {omsPhones.length + callerPhones.length === 0 && <li className="text-slate-500">No phone numbers.</li>}
            </ul>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="mb-1 font-semibold text-slate-800">Guarantors</p>
            {data.guarantors.length === 0 ? (
              <p className="text-sm text-slate-500">No guarantors added.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {data.guarantors.map((g) => (
                  <li key={g.id} className={g.active ? 'text-slate-900' : 'text-slate-400'}>
                    {g.name} · {g.phone} · {relationLabel(g)}{' '}
                    <span className="text-slate-500">
                      · added by {nameOf(data.people, g.added_by)} on {fmtDate(g.added_at)}
                      {!g.active ? ' · Removed' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <Card>
        <p className="font-semibold text-slate-800">Call history</p>
        <p className="mb-2 text-sm text-slate-600">
          {data.calls.length} call{data.calls.length === 1 ? '' : 's'}
          {view.lastCall &&
            ` · last call ${fmtDateTime(view.lastCall.logged_at)} by ${nameOf(data.people, view.lastCall.caller_id)}`}
          {view.latestPromise?.promised_at && ` · latest promise ${fmtDateTime(view.latestPromise.promised_at)}`}
        </p>
        {data.calls.length === 0 ? (
          <p className="text-sm text-slate-500">No calls yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Date</th>
                  <th className="py-1 pr-3 font-medium">Caller</th>
                  <th className="py-1 pr-3 font-medium">Contact</th>
                  <th className="py-1 pr-3 font-medium">Result</th>
                  <th className="py-1 pr-3 font-medium">Promised for</th>
                  <th className="py-1 pr-3 font-medium">Call back at</th>
                  <th className="py-1 pr-3 font-medium">Note</th>
                  <th className="py-1 font-medium">Min</th>
                </tr>
              </thead>
              <tbody>
                {data.calls.map((c) => (
                  <Fragment key={c.id}>
                  <tr className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap py-1 pr-3">{fmtDateTime(c.logged_at)}</td>
                    <td className="py-1 pr-3">{nameOf(data.people, c.caller_id)}</td>
                    <td className="py-1 pr-3">
                      {contactLabel(c)}
                      {c.contact_type === 'guarantor' && c.guarantor_id != null
                        ? ` · ${view.guarantorName.get(c.guarantor_id) ?? '?'}`
                        : ''}
                    </td>
                    <td className="py-1 pr-3">
                      {outcomeLabel(c)}
                      {data.corrections.has(c.id) && (
                        <span className="ml-1 rounded bg-amber-100 px-1 text-xs text-amber-800">Corrected</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-1 pr-3">{promisedFor(c)}</td>
                    <td className="whitespace-nowrap py-1 pr-3">{callBackAt(c)}</td>
                    <td className="py-1 pr-3">{c.note ?? ''}</td>
                    <td className="py-1">{estMinutes(c)}</td>
                  </tr>
                  {data.corrections.has(c.id) && (
                    <tr className="align-top">
                      <td colSpan={8} className="pb-2">
                        <CorrectionTrail fixes={data.corrections.get(c.id) ?? []} people={data.people} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <p className="mb-2 font-semibold text-slate-800">Repo</p>
          <p className="text-sm text-slate-700">
            {data.repo ? (REPO_STATE_LABEL[data.repo.state] ?? data.repo.state) : 'No repo claim.'}
          </p>
          {data.repoEvents.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {data.repoEvents.map((e) => (
                <li key={e.id}>
                  <span className="text-slate-500">{fmtDateTime(e.created_at)}</span> ·{' '}
                  <span className="font-medium text-slate-800">{REPO_EVENT_LABEL[e.event] ?? e.event}</span> ·{' '}
                  {nameOf(data.people, e.actor_id)}
                  {e.note ? ` · ${e.note}` : ''}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <p className="mb-2 font-semibold text-slate-800">Payments seen</p>
          {data.snapshots.length === 0 ? (
            <p className="text-sm text-slate-500">No uploads saved for this customer yet.</p>
          ) : view.payments.length === 0 ? (
            <p className="text-sm text-slate-500">
              No payment seen in the uploads since {shortDate(data.snapshots[0].snapshot_date)}.
            </p>
          ) : (
            <ul className="space-y-1 text-sm">
              {view.payments.map((p) => (
                <li key={p.to}>
                  Between {shortDate(p.from)} and {shortDate(p.to)}:{' '}
                  <span className="font-semibold text-emerald-700">
                    {repoConfirmed ? 'balance dropped' : 'paid'} {formatPKR(p.drop)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Based on the daily OMS uploads; a payment shows up after the next upload.
          </p>
        </Card>
      </div>
    </div>
  )
}

/** M6: the original result of a corrected call, then every correction (who, when, what, why). */
function CorrectionTrail({ fixes, people }: { fixes: CustomerCorrection[]; people: Map<string, Person> }) {
  if (fixes.length === 0) return null
  const first = fixes[0]
  const describe = (outcome: string, promised: string | null, callback: string | null, note: string | null) =>
    [
      outcomeLabel({ outcome }),
      promised ? `for ${fmtDateTime(promised)}` : '',
      callback ? `call back ${fmtDateTime(callback)}` : '',
      note ? `"${note}"` : '',
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <div className="space-y-0.5 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">
      <p>
        <span className="font-medium">Original:</span>{' '}
        {describe(first.old_outcome, first.old_promised_at, first.old_callback_at, first.old_note)}
      </p>
      {fixes.map((f) => (
        <p key={f.id}>
          <span className="font-medium">
            Corrected {fmtDateTime(f.corrected_at)} by {nameOf(people, f.corrected_by)}:
          </span>{' '}
          {describe(f.new_outcome, f.new_promised_at, f.new_callback_at, f.new_note)} · reason: {f.reason}
        </p>
      ))}
    </div>
  )
}
