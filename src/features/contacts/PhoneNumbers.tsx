import { useCallback, useEffect, useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { Button } from '../../shared/components'
import { formatDate } from '../../shared/lib/format'
import { addAccountPhone, fetchAccountPhones, setPhoneStatus, type AccountPhone } from './phonesApi'

// Y3a: the customer card's numbers (manual 3.2, 11 "Confirmed as already planned in Y3").
// Call buttons show only numbers in use: numbers added by callers first (newest first), then OMS's.
// Any number can be marked "not in use" (it moves to a grey list and can be put back).
// OMS numbers come from the account; account_phones only holds added numbers and status changes,
// so the daily upload never overwrites what callers saved.

type Line = { phone: string; fromOms: boolean; inUse: boolean; note: string | null; addedAt: string | null }

function buildLines(omsPhones: string[], rows: AccountPhone[]): Line[] {
  const byPhone = new Map(rows.map((r) => [r.phone, r]))
  const added: Line[] = rows
    .filter((r) => r.source === 'caller')
    .map((r) => ({ phone: r.phone, fromOms: false, inUse: r.status === 'active', note: r.note, addedAt: r.added_at }))
  const oms: Line[] = omsPhones
    .filter((p) => byPhone.get(p)?.source !== 'caller') // an OMS number a caller had added earlier shows once
    .map((p) => ({ phone: p, fromOms: true, inUse: byPhone.get(p)?.status !== 'not_in_use', note: null, addedAt: null }))
  return [...added, ...oms]
}

export function PhoneNumbers({
  accountNo,
  omsPhones,
  onCall,
    whatsAppHref,
  onWhatsApp,
  locked = false,
}: {
  accountNo: string
  omsPhones: (string | null | undefined)[]
  onCall: (phone: string) => void
    whatsAppHref?: (phone: string) => string
  onWhatsApp?: (phone: string) => void
  locked?: boolean // M7c: another customer's call isn't logged yet, so Call is off (WhatsApp still works)
}) {
  const [rows, setRows] = useState<AccountPhone[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null) // phone being changed
  const [confirming, setConfirming] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newPhone, setNewPhone] = useState('')
  const [newNote, setNewNote] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      setRows(await fetchAccountPhones(accountNo))
      setLoadError(null)
    } catch (e) {
      setLoadError(friendlyError(e, 'Could not load the added numbers.'))
    }
  }, [accountNo])

  useEffect(() => {
    void load()
  }, [load])

  const oms = [...new Set(omsPhones.filter((p): p is string => !!p))]
  const lines = buildLines(oms, rows)
  const inUse = lines.filter((l) => l.inUse)
  const notInUse = lines.filter((l) => !l.inUse)

  async function changeStatus(phone: string, inUseNow: boolean) {
    setBusy(phone)
    setError(null)
    try {
      await setPhoneStatus(accountNo, phone, inUseNow ? 'active' : 'not_in_use')
      setConfirming(null)
      await load()
    } catch (e) {
      setError(friendlyError(e, 'Could not change the number.', SLOW_SAVE_MESSAGE))
    } finally {
      setBusy(null)
    }
  }

  async function saveNew() {
    setSaving(true)
    setError(null)
    try {
      await addAccountPhone(accountNo, newPhone.trim(), newNote.trim() || null)
      setNewPhone('')
      setNewNote('')
      setAdding(false)
      await load()
    } catch (e) {
      setError(friendlyError(e, 'Could not save the number.', SLOW_SAVE_MESSAGE))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      {inUse.length === 0 && <p className="text-center text-sm text-slate-500">No number in use. Add a new number below.</p>}

      {inUse.map((l) => (
        <div key={l.phone} className="space-y-1">
          <div className="flex gap-2">
          <div className="min-w-0 flex-1">
          {locked ? (
            <span
              aria-disabled="true"
              className="flex min-h-14 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 text-lg font-bold text-slate-500"
            >
              📞 Call {l.phone}
            </span>
          ) : (
            <a
              href={`tel:${l.phone}`}
              onClick={() => onCall(l.phone)}
              className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-lg font-bold text-white active:bg-emerald-700"
            >
              📞 Call {l.phone}
            </a>
          )}
          </div>
          {whatsAppHref && (
            <a
              href={whatsAppHref(l.phone)}
              target="_blank"
              rel="noreferrer"
              onClick={() => onWhatsApp?.(l.phone)}
              aria-label={`WhatsApp ${l.phone}`}
              className="flex min-h-14 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#25D366] px-4 font-bold text-white active:brightness-90"
            >
              💬 WhatsApp
            </a>
          )}
          </div>
          <div className="flex items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <span>
              {l.fromOms ? 'From OMS' : `Added ${formatDate(l.addedAt)}`}
              {l.note ? ` · ${l.note}` : ''}
            </span>
            {confirming === l.phone ? (
              <span className="flex items-center gap-3">
                <button
                  type="button"
                  className="font-semibold text-red-600"
                  disabled={busy === l.phone}
                  onClick={() => void changeStatus(l.phone, false)}
                >
                  {busy === l.phone ? 'Saving…' : 'Yes, not in use'}
                </button>
                <button type="button" className="text-slate-600" onClick={() => setConfirming(null)}>
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" className="font-medium text-slate-600 underline" onClick={() => setConfirming(l.phone)}>
                Not in use
              </button>
            )}
          </div>
        </div>
      ))}

      {notInUse.length > 0 && (
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Not in use</p>
          {notInUse.map((l) => (
            <div key={l.phone} className="flex items-center justify-between gap-2 py-1 text-sm">
              <span className="text-slate-400 line-through">{l.phone}</span>
              <button
                type="button"
                className="text-xs font-medium text-emerald-700 underline"
                disabled={busy === l.phone}
                onClick={() => void changeStatus(l.phone, true)}
              >
                {busy === l.phone ? 'Saving…' : 'Mark in use again'}
              </button>
            </div>
          ))}
        </div>
      )}

      {adding ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
          <label className="block text-sm">
            <span className="font-medium text-slate-700">New number</span>
            <input
              type="tel"
              inputMode="tel"
              placeholder="03001234567"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Note (optional)</span>
            <input
              type="text"
              placeholder="e.g. customer's new number, brother's number"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button disabled={newPhone.trim().length < 10 || saving} onClick={() => void saveNew()}>
              {saving ? 'Saving…' : 'Save number'}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" fullWidth onClick={() => setAdding(true)}>
          + Add a new number
        </Button>
      )}

      {(error || loadError) && <p className="text-sm text-red-600">{error ?? loadError}</p>}
    </div>
  )
}