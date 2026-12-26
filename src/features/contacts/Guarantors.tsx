import { useCallback, useEffect, useState } from 'react'
import { friendlyError, SLOW_SAVE_MESSAGE } from '../../shared/lib/requestErrors'
import { Button, Card } from '../../shared/components'
import {
  RELATIONS,
  addGuarantor,
  fetchGuarantors,
  relationLabel,
  removeGuarantor,
  updateGuarantor,
  type Guarantor,
  type GuarantorInput,
} from './guarantorsApi'

// Y3b: guarantors on the customer card (manual 3.2, 11 "Confirmed as already planned in Y3").
// Typed once, saved on the account, then a tap-to-call button for any caller of that account.
// Edit and remove are kept in guarantors_history by the database functions.

const EMPTY: GuarantorInput = { name: '', phone: '', relation: '', relationNote: '' }

export function Guarantors({
  accountNo,
  onCall,
  locked = false,
  whatsAppHref,
  onWhatsApp,
}: {
  accountNo: string
  onCall: (phone: string, guarantor: Guarantor) => void
  locked?: boolean // M7c: another customer's call isn't logged yet, so Call is off (WhatsApp still works)
  whatsAppHref?: (guarantor: Guarantor) => string // M9: WhatsApp link for this guarantor
  onWhatsApp?: (guarantor: Guarantor) => void
}) {
  const [list, setList] = useState<Guarantor[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<number | 'new' | null>(null) // guarantor id, a new one, or none
  const [form, setForm] = useState<GuarantorInput>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<number | null>(null)

  const load = useCallback(async () => {
    try {
      setList(await fetchGuarantors(accountNo))
    } catch (e) {
      setError(friendlyError(e, 'Could not load the guarantors.'))
    }
  }, [accountNo])

  useEffect(() => {
    void load()
  }, [load])

  function openForm(g?: Guarantor) {
    setError(null)
    setConfirmRemove(null)
    if (g) {
      setForm({ name: g.name, phone: g.phone, relation: g.relation, relationNote: g.relation_note ?? '' })
      setEditing(g.id)
    } else {
      setForm(EMPTY)
      setEditing('new')
    }
  }

  const valid =
    form.name.trim() !== '' &&
    form.phone.trim().length >= 10 &&
    form.relation !== '' &&
    (form.relation !== 'other' || form.relationNote.trim() !== '')

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const input = { ...form, name: form.name.trim(), phone: form.phone.trim(), relationNote: form.relationNote.trim() }
      if (editing === 'new') await addGuarantor(accountNo, input)
      else if (typeof editing === 'number') await updateGuarantor(editing, input)
      setEditing(null)
      await load()
    } catch (e) {
      setError(friendlyError(e, 'Could not save the guarantor.', SLOW_SAVE_MESSAGE))
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: number) {
    setSaving(true)
    setError(null)
    try {
      await removeGuarantor(id)
      setConfirmRemove(null)
      await load()
    } catch (e) {
      setError(friendlyError(e, 'Could not remove the guarantor.', SLOW_SAVE_MESSAGE))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="space-y-3">
      <p className="font-semibold text-slate-800">Guarantors</p>

      {list.length === 0 && editing !== 'new' && <p className="text-sm text-slate-500">No guarantor saved yet.</p>}

      {list.map((g) =>
        editing === g.id ? null : (
          <div key={g.id} className="space-y-1 border-t border-slate-100 pt-2">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-medium text-slate-800">{g.name}</p>
              <p className="text-xs text-slate-500">{relationLabel(g)}</p>
            </div>
            <div className="flex gap-2">
            <div className="min-w-0 flex-1">
            {locked ? (
              <span
                aria-disabled="true"
                className="flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 font-bold text-slate-500"
              >
                📞 Call guarantor {g.phone}
              </span>
            ) : (
              <a
                href={`tel:${g.phone}`}
                onClick={() => onCall(g.phone, g)}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-sky-700 font-bold text-white active:bg-sky-800"
              >
                📞 Call guarantor {g.phone}
              </a>
            )}
            </div>
            {whatsAppHref && (
              <a
                href={whatsAppHref(g)}
                target="_blank"
                rel="noreferrer"
                onClick={() => onWhatsApp?.(g)}
                aria-label={`WhatsApp ${g.name}`}
                className="flex min-h-12 shrink-0 items-center justify-center gap-1 rounded-xl bg-[#25D366] px-4 font-bold text-white active:brightness-90"
              >
                💬 WhatsApp
              </a>
            )}
            </div>
            <div className="flex justify-end gap-4 text-xs">
              {confirmRemove === g.id ? (
                <>
                  <button type="button" className="font-semibold text-red-600" disabled={saving} onClick={() => void remove(g.id)}>
                    {saving ? 'Removing…' : 'Yes, remove'}
                  </button>
                  <button type="button" className="text-slate-600" onClick={() => setConfirmRemove(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="font-medium text-slate-600 underline" onClick={() => openForm(g)}>
                    Edit
                  </button>
                  <button type="button" className="font-medium text-slate-600 underline" onClick={() => setConfirmRemove(g.id)}>
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>
        ),
      )}

      {editing !== null ? (
        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="text-sm font-semibold text-slate-700">{editing === 'new' ? 'New guarantor' : 'Edit guarantor'}</p>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Name</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Mobile number</span>
            <input
              type="tel"
              inputMode="tel"
              placeholder="03001234567"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium text-slate-700">Relation to customer</span>
            <select
              value={form.relation}
              onChange={(e) => setForm({ ...form, relation: e.target.value })}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
            >
              <option value="">Choose…</option>
              {RELATIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          {form.relation === 'other' && (
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Relation (required)</span>
              <input
                type="text"
                placeholder="e.g. landlord, shopkeeper"
                value={form.relationNote}
                onChange={(e) => setForm({ ...form, relationNote: e.target.value })}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
              />
            </label>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button disabled={!valid || saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" fullWidth onClick={() => openForm()}>
          + Add guarantor
        </Button>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </Card>
  )
}