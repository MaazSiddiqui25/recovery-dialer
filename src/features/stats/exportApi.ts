// M4b (Maaz): data for the calls Excel export (manual section 3.1 M4, section 11 "Call history is never overwritten").
// One row per call, oldest first. Reads only; admin row-level security already allows reading every call.

import { supabase } from '../../shared/lib/supabase'

export type ExportCaller = { id: string; username: string; full_name: string | null }

export type ExportCall = {
  id: number
  logged_at: string
  call_started_at: string | null
  caller_id: string
  caller: string // username, or "?" if the profile is missing
  account_no: string
  customer_name: string
  branch: string
  contact_type: string
  outcome: string
  promised_at: string | null
  callback_at: string | null
  phone_dialed: string | null
  note: string | null
  original_outcome: string | null // M6: the result before the first correction; null if never corrected
}

const PAGE = 1000 // Supabase returns at most 1000 rows per request

/** All callers (active and switched off), so old calls still show a name. */
export async function loadCallers(): Promise<ExportCaller[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name')
    .eq('role', 'caller')
    .order('username')
  if (error) throw new Error(error.message)
  return (data ?? []) as ExportCaller[]
}

/** Start of a Karachi day (YYYY-MM-DD) as a timestamp. */
const dayStart = (d: string) => `${d}T00:00:00+05:00`

/** The day after d (YYYY-MM-DD). */
function nextDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10)
}

type Joined = { customer_name: string | null; branch: string | null } | null
type JoinedProfile = { username: string } | null
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

/**
 * Every call logged from `from` to `to` (both Karachi dates, inclusive), oldest first.
 * callerId = null means all callers.
 */
export async function loadCalls(from: string, to: string, callerId: string | null): Promise<ExportCall[]> {
  const rows: ExportCall[] = []
  for (let start = 0; ; start += PAGE) {
    let q = supabase
      .from('calls')
      .select(
        'id, logged_at, call_started_at, caller_id, account_no, contact_type, outcome, promised_at, callback_at, phone_dialed, note, accounts(customer_name, branch), profiles(username)',
      )
      .gte('logged_at', dayStart(from))
      .lt('logged_at', dayStart(nextDay(to)))
      .order('logged_at')
      .order('id')
      .range(start, start + PAGE - 1)
    if (callerId) q = q.eq('caller_id', callerId)

    const { data, error } = await q
    if (error) throw new Error(error.message)

    for (const r of data ?? []) {
      const acc = one(r.accounts as unknown as Joined | Joined[])
      const prof = one(r.profiles as unknown as JoinedProfile | JoinedProfile[])
      rows.push({
        id: r.id,
        logged_at: r.logged_at,
        call_started_at: r.call_started_at,
        caller_id: r.caller_id,
        caller: prof?.username ?? '?',
        account_no: r.account_no,
        customer_name: acc?.customer_name ?? '',
        branch: acc?.branch ?? '',
        contact_type: r.contact_type,
        outcome: r.outcome,
        promised_at: r.promised_at,
        callback_at: r.callback_at,
        phone_dialed: r.phone_dialed,
        note: r.note,
        original_outcome: null,
      })
    }
    if (!data || data.length < PAGE) break
  }
  await addOriginals(rows)
  return rows
}

/** M6: fills original_outcome for calls that were corrected (manual 5.12). */
async function addOriginals(rows: ExportCall[]) {
  const ids = rows.map((r) => r.id)
  const original = new Map<number, string>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from('call_corrections')
      .select('call_id, old_outcome, corrected_at, id')
      .in('call_id', ids.slice(i, i + 200))
      .order('corrected_at')
      .order('id')
    if (error) throw new Error(error.message)
    for (const c of data ?? []) if (!original.has(c.call_id)) original.set(c.call_id, c.old_outcome)
  }
  for (const r of rows) r.original_outcome = original.get(r.id) ?? null
}