// M2c (Maaz): small form on the assign screen to add a caller.
// The login is created by the `create-caller` Edge Function; the password is shown once
// so the admin can give it to the caller.

import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '../../shared/components'
import { createCaller } from './assignmentApi'

function suggestPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789' // no look-alikes (l/1, o/0)
  const bytes = new Uint32Array(10)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

export function AddCallerForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false)
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState(suggestPassword)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const name = username.trim().toLowerCase()
      await createCaller({ username: name, full_name: fullName.trim(), password })
      setCreated({ username: name, password })
      setUsername('')
      setFullName('')
      setPassword(suggestPassword())
      onCreated()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className="space-y-2">
        {created && <CreatedNote {...created} />}
        <Button variant="secondary" onClick={() => { setOpen(true); setCreated(null) }}>
          + Add caller
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-slate-200 p-3">
      <h3 className="font-semibold text-slate-800">Add caller</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm">
          <span className="text-slate-700">Username (for login)</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="e.g. ali"
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3"
          />
        </label>
        <label className="block text-sm">
          <span className="text-slate-700">Full name</span>
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Ali Khan"
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3"
          />
        </label>
        <label className="block text-sm">
          <span className="text-slate-700">Password (min 8)</span>
          <div className="mt-1 flex gap-2">
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="block min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono"
            />
            <button type="button" className="text-xs text-slate-500 underline" onClick={() => setPassword(suggestPassword())}>
              new
            </button>
          </div>
        </label>
      </div>
      <p className="text-xs text-slate-500">Usernames: 3–30 lowercase letters, numbers, "_" or ".". The caller logs in with this username and password.</p>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="flex gap-2">
        <Button type="submit" loading={busy}>
          Create caller
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

function CreatedNote({ username, password }: { username: string; password: string }) {
  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      Caller created. Give them these login details now (the password is not shown again):{' '}
      <span className="font-mono font-semibold">{username}</span> /{' '}
      <span className="font-mono font-semibold">{password}</span>
    </div>
  )
}