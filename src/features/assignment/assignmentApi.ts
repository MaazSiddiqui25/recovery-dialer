// M2b (Maaz): data for the admin assignment screen.
// Reads use the admin's row-level security (admin sees everything).
// Writes go through the M2a database functions (manual 5.6).

import { supabase } from '../../shared/lib/supabase'

export type AccountRow = {
  account_no: string
  customer_name: string | null
  phone: string | null
  branch: string | null
  dealer_name: string | null
  arrears: number
  installment_amount: number | null
  next_due_date: string | null
  first_installment_due: string | null
  caller_id: string | null
  repo_confirmed: boolean // M2i: confirmed repo (callers don't see it; left out of the status filters)
}

export type Caller = {
  id: string
  username: string
  full_name: string | null
  active: boolean
}

export type AssignResult = {
  assigned: number
  reassigned: number
  unchanged: number
  not_found: string[]
  inactive: string[]
}

const PAGE = 1000 // Supabase returns at most 1000 rows per request

/** All active accounts with their current caller (null = unassigned). */
export async function loadAccounts(): Promise<AccountRow[]> {
  // M2i: confirmed repos, so the status filters can leave them out like the dashboard does (manual 5.9).
  const repo = await supabase.from('repo_status').select('account_no').eq('state', 'confirmed')
  if (repo.error) throw new Error(repo.error.message)
  const confirmed = new Set((repo.data ?? []).map((r: { account_no: string }) => r.account_no))

  const rows: AccountRow[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('accounts')
      .select(
        'account_no, customer_name, phone, branch, dealer_name, arrears, installment_amount, next_due_date, first_installment_due, assignments(caller_id)',
      )
      .eq('is_active', true)
      .order('account_no')
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)

    for (const r of data ?? []) {
      // One assignment per account; PostgREST may give an object or a one-item list.
      const a = r.assignments as unknown as { caller_id: string } | { caller_id: string }[] | null
      const assignment = Array.isArray(a) ? a[0] : a
      rows.push({
        account_no: r.account_no,
        customer_name: r.customer_name,
        phone: r.phone,
        branch: r.branch,
        dealer_name: r.dealer_name,
        arrears: Number(r.arrears ?? 0),
        installment_amount: r.installment_amount === null ? null : Number(r.installment_amount),
        next_due_date: r.next_due_date,
        first_installment_due: r.first_installment_due ?? null,
        caller_id: assignment?.caller_id ?? null,
        repo_confirmed: confirmed.has(r.account_no),
      })
    }
    if (!data || data.length < PAGE) break
  }
  return rows
}

/** Every caller (active and inactive), by name. */
export async function loadCallers(): Promise<Caller[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, active')
    .eq('role', 'caller')
    .order('username')
  if (error) throw new Error(error.message)
  return (data ?? []) as Caller[]
}

export async function assignAccounts(accountNos: string[], callerId: string): Promise<AssignResult> {
  const { data, error } = await supabase.rpc('assign_accounts', {
    p_account_nos: accountNos,
    p_caller_id: callerId,
  })
  if (error) throw new Error(error.message)
  return data as AssignResult
}

export async function unassignAccounts(accountNos: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('unassign_accounts', { p_account_nos: accountNos })
  if (error) throw new Error(error.message)
  return (data as { unassigned: number }).unassigned
}

export async function setCallerActive(callerId: string, active: boolean): Promise<number> {
  const { data, error } = await supabase.rpc('set_caller_active', {
    p_caller_id: callerId,
    p_active: active,
  })
  if (error) throw new Error(error.message)
  return (data as { unassigned: number }).unassigned
}

export function callerLabel(c: Caller): string {
  return c.full_name ? `${c.full_name} (${c.username})` : c.username
}

/** M2c: create a caller login + profile through the `create-caller` Edge Function (admin only). */
export async function createCaller(input: { username: string; full_name: string; password: string }): Promise<void> {
  const { error } = await supabase.functions.invoke('create-caller', { body: input })
  if (!error) return
  // The function answers with { error: "..." }; show that text instead of a generic message.
  const context = (error as { context?: Response }).context
  if (context && typeof context.json === 'function') {
    try {
      const body = (await context.json()) as { error?: string }
      if (body?.error) throw new Error(body.error)
    } catch (inner) {
      if (inner instanceof Error && inner.message) throw inner
    }
  }
  throw new Error(error.message)
}