import { useEffect, useState } from 'react'
import { supabase } from '../../shared/lib/supabase'
import { isTimeout, recordAppEvent } from '../../shared/lib/requestErrors'
import type { Database } from '../../types/database'

// M14b (Maaz, manual 5.16): Save in the background.
// Save puts the call result in a list on the phone (one list per user) and returns at once; the
// result is then sent with a client_id made on the phone. calls.client_id is unique, so a result sent
// twice (the answer was lost, the phone retried) is saved only once.
// Not sent (no internet, time-out) -> stays in the list and is tried again every 30 s, when the app
// comes back on screen and when the phone is back online. The list survives sign-out and is sent the
// next time that caller logs in.
// Refused by the database (not a network problem) -> kept with the reason and not retried; the caller
// sees it and can remove it after saving the result again.

type CallInsert = Database['public']['Tables']['calls']['Insert']

export type UnsentCall = {
  clientId: string
  row: CallInsert // includes client_id
  customerName: string | null
  savedAt: string // when the caller tapped Save
  tries: number
  refused: string | null // the database said no (reason); null = still to send
}

const PREFIX = 'recovery-dialer:unsent-calls:'
const RETRY_EVERY_MS = 30_000

const listeners = new Set<() => void>()
function changed() {
  listeners.forEach((f) => f())
}

function read(userId: string): UnsentCall[] {
  try {
    const list = JSON.parse(localStorage.getItem(PREFIX + userId) ?? '[]')
    return Array.isArray(list) ? (list as UnsentCall[]) : []
  } catch {
    return []
  }
}

function write(userId: string, list: UnsentCall[]) {
  localStorage.setItem(PREFIX + userId, JSON.stringify(list))
  changed()
}

/** Changes one entry by client id (read again first, so nothing added meanwhile is lost). */
function update(userId: string, clientId: string, f: (c: UnsentCall) => UnsentCall | null) {
  const list = read(userId)
    .map((c) => (c.clientId === clientId ? f(c) : c))
    .filter((c): c is UnsentCall => c !== null)
  try {
    write(userId, list)
  } catch {
    // storage blocked: nothing more we can do
  }
}

export function unsentCalls(userId: string | null | undefined): UnsentCall[] {
  return userId ? read(userId) : []
}

/** Removes a refused result (the caller saved it again or doesn't need it). */
export function removeUnsent(userId: string, clientId: string) {
  update(userId, clientId, () => null)
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  // older phones: random v4 UUID by hand
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

async function insert(row: CallInsert): Promise<'saved' | { refused: string } | 'retry'> {
  try {
    const { error } = await supabase.from('calls').insert(row)
    if (!error) return 'saved'
    // Already saved earlier (the answer of the first try was lost): done.
    if (error.code === '23505' && /client_id/.test(error.message)) return 'saved'
    // network / time-out, or the login needs renewing (PGRST3xx): try again later
    if (isTimeout(error) || !error.code || error.code.startsWith('PGRST3')) return 'retry'
    return { refused: error.message }
  } catch (e) {
    return isTimeout(e) || e instanceof TypeError ? 'retry' : { refused: e instanceof Error ? e.message : String(e) }
  }
}

let sending = false

/** Sends every result still in the list, oldest first. Safe to call often. */
export async function sendUnsent(userId: string | null | undefined): Promise<void> {
  if (!userId || sending) return
  sending = true
  try {
    for (const c of read(userId)) {
      if (c.refused) continue
      if (c.tries > 0) recordAppEvent('unsent_retry', String(c.row.account_no ?? ''))
      const started = performance.now()
      const result = await insert(c.row)
      if (result === 'saved') {
        if (c.tries === 0) recordAppEvent('save', null, Math.round(performance.now() - started))
        update(userId, c.clientId, () => null)
      } else if (result === 'retry') {
        update(userId, c.clientId, (x) => ({ ...x, tries: x.tries + 1 }))
        break // the network is down: try the rest later
      } else {
        update(userId, c.clientId, (x) => ({ ...x, tries: x.tries + 1, refused: result.refused }))
      }
    }
  } finally {
    sending = false
  }
}

/**
 * Save: adds the result to the phone's list and starts sending it. Returns at once.
 * If the phone can't store it (storage blocked), it is sent directly and the caller waits, as before.
 */
export async function submitCall(row: Omit<CallInsert, 'client_id'>, customerName: string | null = null): Promise<void> {
  const userId = row.caller_id
  const clientId = newId()
  const full: CallInsert = { ...row, client_id: clientId }
  const entry: UnsentCall = { clientId, row: full, customerName, savedAt: new Date().toISOString(), tries: 0, refused: null }
  try {
    write(userId, [...read(userId), entry])
  } catch {
    const result = await insert(full)
    if (result === 'saved') return
    throw new Error(result === 'retry' ? 'TimeoutError: request timed out' : result.refused)
  }
  void sendUnsent(userId)
}

/** Keeps sending while someone is logged in. Returns the stop function (for useEffect). */
export function startSendingUnsent(userId: string): () => void {
  const send = () => void sendUnsent(userId)
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') send()
  }, RETRY_EVERY_MS)
  const onVisible = () => {
    if (document.visibilityState === 'visible') send()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('online', send)
  send()
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('online', send)
  }
}

/** The logged-in caller's unsent results; the screen updates when the list changes. */
export function useUnsentCalls(userId: string | null | undefined): UnsentCall[] {
  const [list, setList] = useState(() => unsentCalls(userId))
  useEffect(() => {
    const refresh = () => setList(unsentCalls(userId))
    refresh()
    listeners.add(refresh)
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREFIX + userId) refresh()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      listeners.delete(refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [userId])
  return list
}
