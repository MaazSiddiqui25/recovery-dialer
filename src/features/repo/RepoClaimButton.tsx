// M3c (Maaz): everything repo on the caller's customer card (manual section 6, "RepoClaimButton").
// No claim yet / rejected  -> "Repo claim" button with a required reason (calls claim_repo)
// rejected                 -> red line "Repo rejected by admin: <reason>"
// potential / forwarded    -> yellow "Potential repo, waiting for admin" + the claim reason, no button
// confirmed                -> "Repo confirmed"
// Below: the account's repo history, newest first.

import { useCallback, useEffect, useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { useAuth } from '../../shared/lib/authContext'
import { claimRepo, fetchRepoStatus, fetchRepoSteps } from './claimApi'
import type { RepoStatus, RepoStep } from './claimApi'

const QUICK_REASONS = ['Customer wants to return the phone', 'Customer says he returned the phone to the shop']

const STEP_LABEL: Record<RepoStep['event'], string> = {
  claimed: 'Repo claimed',
  forwarded: 'Sent for confirmation',
  confirmed: 'Repo confirmed',
  rejected: 'Claim rejected',
  admin_added: 'Repo added by admin',
}

const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

export function RepoClaimButton({
  accountNo,
  onDone,
  data,
}: {
  accountNo: string
  onDone: () => void | Promise<void>
  // M14: repo state and steps from the customer card's one request; fetched here only if missing
  data?: { status: RepoStatus | null; steps: RepoStep[] }
}) {
  const { session } = useAuth()
  const me = session?.user.id ?? null

  const [ownStatus, setStatus] = useState<RepoStatus | null>(null)
  const [ownSteps, setSteps] = useState<RepoStep[]>([])
  const [ownLoading, setLoading] = useState(!data)
  const status = data ? data.status : ownStatus
  const steps = data ? data.steps : ownSteps
  const loading = data ? false : ownLoading
  const external = !!data
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (external) return // the card reloads it (onDone)
    try {
      const [s, e] = await Promise.all([fetchRepoStatus(accountNo), fetchRepoSteps(accountNo)])
      setStatus(s)
      setSteps(e)
      setError(null)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }, [accountNo, external])

  useEffect(() => {
    load()
  }, [load])

  async function submit() {
    setSaving(true)
    setError(null)
    try {
      await claimRepo(accountNo, reason.trim())
      setFormOpen(false)
      setReason('')
      await load()
      await onDone()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  // Callers can't read other people's profiles, so steps show "You", "Admin" or "Earlier caller".
  function who(step: RepoStep): string {
    if (step.actor_id === me) return 'You'
    if (step.event === 'claimed') return 'Earlier caller'
    return 'Admin'
  }

  if (loading) {
    return (
      <Card className="flex justify-center">
        <Spinner className="h-5 w-5 text-emerald-600" />
      </Card>
    )
  }

  const state = status?.state ?? null
  const canClaim = state === null || state === 'rejected'

  return (
    <Card className="space-y-3">
      <p className="font-semibold text-slate-800">Repo</p>

      {(state === 'potential' || state === 'forwarded') && (
        <div className="rounded-xl border-l-4 border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Potential repo, waiting for admin</p>
          {status?.note && <p className="mt-1">“{status.note}”</p>}
          <p className="mt-1 text-xs">You can still call this customer.</p>
        </div>
      )}

      {state === 'confirmed' && (
        <div className="rounded-xl border-l-4 border-emerald-600 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
          Repo confirmed
        </div>
      )}

      {state === 'rejected' && (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          Repo rejected by admin{status?.admin_note ? `: ${status.admin_note}` : '.'}
        </p>
      )}

      {canClaim && !formOpen && (
        <Button variant="secondary" fullWidth onClick={() => setFormOpen(true)}>
          Repo claim
        </Button>
      )}

      {canClaim && formOpen && (
        <div className="space-y-2">
          <p className="text-sm text-slate-700">Why should this be a repo? (required)</p>
          <div className="flex flex-wrap gap-2">
            {QUICK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  reason === r ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-300 text-slate-700'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Write what the customer said"
            className="w-full rounded-xl border border-slate-300 p-2 text-sm"
          />
          <div className="flex gap-2">
            <Button disabled={saving || !reason.trim()} loading={saving} onClick={submit}>
              Send claim
            </Button>
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setFormOpen(false)
                setReason('')
                setError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-700">{error}</p>}

      {steps.length > 0 && (
        <div className="border-t border-slate-100 pt-2">
          <p className="mb-1 text-xs font-semibold text-slate-500">Repo history</p>
          <ol className="space-y-1 text-sm">
            {steps.map((s) => (
              <li key={s.id}>
                <span className="text-slate-500">{dateTimeFmt.format(new Date(s.created_at))}</span>{' '}
                <span className="font-medium text-slate-800">{STEP_LABEL[s.event]}</span>{' '}
                <span className="text-slate-500">· {who(s)}</span>
                {s.note && <span className="block text-slate-600">“{s.note}”</span>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  )
}