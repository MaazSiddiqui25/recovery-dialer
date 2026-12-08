// M3b (Maaz): data for the admin repo page (manual 5.7). Reads use the admin's
// row-level security; every change goes through the M3a database functions.

import { supabase } from '../../shared/lib/supabase'

export type RepoState = 'potential' | 'forwarded' | 'confirmed' | 'rejected'

export type RepoRow = {
  account_no: string
  state: RepoState
  note: string | null // the latest claim reason (or the manual-add note)
  set_by: string | null // who claimed (or added) it
  set_at: string
  confirmed_at: string | null
  admin_note: string | null
  forwarded_at: string | null
  rejected_at: string | null
  customer_name: string | null
  phone: string | null
  branch: string | null
  arrears: number
  is_active: boolean
  caller_id: string | null // current caller of the account
}

export type RepoEvent = {
  id: number
  event: 'claimed' | 'forwarded' | 'confirmed' | 'rejected' | 'admin_added'
  note: string | null
  actor_id: string
  created_at: string
}

export type Person = { id: string; username: string; full_name: string | null; role: string }

export type AccountHit = {
  account_no: string
  customer_name: string | null
  phone: string | null
  branch: string | null
  repo_state: RepoState | null
}

type One<T> = T | T[] | null
const first = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

/** Every account that has a repo row, with its customer and current caller. */
export async function loadRepoRows(): Promise<RepoRow[]> {
  const { data, error } = await supabase
    .from('repo_status')
    .select(
      'account_no, state, note, set_by, set_at, confirmed_at, admin_note, forwarded_at, rejected_at, accounts(customer_name, phone, branch, arrears, is_active, assignments(caller_id))',
    )
    .order('set_at', { ascending: true })
  if (error) throw new Error(error.message)

  return (data ?? []).map((r) => {
    const acc = first(
      r.accounts as unknown as One<{
        customer_name: string | null
        phone: string | null
        branch: string | null
        arrears: number | null
        is_active: boolean
        assignments: One<{ caller_id: string }>
      }>,
    )
    return {
      account_no: r.account_no,
      state: r.state as RepoState,
      note: r.note,
      set_by: r.set_by,
      set_at: r.set_at,
      confirmed_at: r.confirmed_at,
      admin_note: r.admin_note ?? null,
      forwarded_at: r.forwarded_at ?? null,
      rejected_at: r.rejected_at ?? null,
      customer_name: acc?.customer_name ?? null,
      phone: acc?.phone ?? null,
      branch: acc?.branch ?? null,
      arrears: Number(acc?.arrears ?? 0),
      is_active: acc?.is_active ?? false,
      caller_id: first(acc?.assignments ?? null)?.caller_id ?? null,
    }
  })
}

/** Everyone who can appear as "claimed by" / "done by" (admin reads all profiles). */
export async function loadPeople(): Promise<Map<string, Person>> {
  const { data, error } = await supabase.from('profiles').select('id, username, full_name, role')
  if (error) throw new Error(error.message)
  return new Map(((data ?? []) as Person[]).map((p) => [p.id, p]))
}

/** Full repo history of one account, newest first. */
export async function loadEvents(accountNo: string): Promise<RepoEvent[]> {
  const { data, error } = await supabase
    .from('repo_events')
    .select('id, event, note, actor_id, created_at')
    .eq('account_no', accountNo)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as RepoEvent[]
}

/** Active accounts matching an account number, customer name or phone (for "Add repo manually"). */
export async function searchAccounts(query: string): Promise<AccountHit[]> {
  // keep only safe characters: the text goes into a PostgREST filter
  const q = query.replace(/[^\p{L}\p{N} ]/gu, '').trim()
  if (q.length < 3) return []
  const { data, error } = await supabase
    .from('accounts')
    .select('account_no, customer_name, phone, branch, repo_status(state)')
    .eq('is_active', true)
    .or(`account_no.ilike.%${q}%,customer_name.ilike.%${q}%,phone.ilike.%${q}%`)
    .order('account_no')
    .limit(20)
  if (error) throw new Error(error.message)
  return (data ?? []).map((r) => ({
    account_no: r.account_no,
    customer_name: r.customer_name,
    phone: r.phone,
    branch: r.branch,
    repo_state: (first(r.repo_status as unknown as One<{ state: RepoState }>)?.state ?? null) as RepoState | null,
  }))
}

async function call(fn: string, args: Record<string, string | null>): Promise<void> {
  const { error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
}

export const forwardRepo = (accountNo: string, note: string) =>
  call('forward_repo', { p_account_no: accountNo, p_note: note.trim() || null })
export const confirmRepo = (accountNo: string, note: string) =>
  call('confirm_repo', { p_account_no: accountNo, p_note: note.trim() || null })
export const rejectRepo = (accountNo: string, reason: string) =>
  call('reject_repo', { p_account_no: accountNo, p_reason: reason })
export const addRepo = (accountNo: string, note: string) =>
  call('add_repo', { p_account_no: accountNo, p_note: note })