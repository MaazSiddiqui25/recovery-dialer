// M-home a (Maaz): data for the admin dashboard (manual 5.9). Reads only.
// Admin row-level security already allows reading everything.

import { supabase } from '../../shared/lib/supabase'

export type DashAccount = {
  account_no: string
  arrears: number
  next_due_date: string | null
  first_installment_due: string | null
  caller_id: string | null
}

export type DashCaller = {
  id: string
  username: string
  full_name: string | null
}

export type LastUpload = {
  file_name: string | null
  created_at: string
  total_rows: number | null
}

const PAGE = 1000 // Supabase returns at most 1000 rows per request

/** All active accounts with their caller (null = unassigned). */
async function loadAccounts(): Promise<DashAccount[]> {
  const rows: DashAccount[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('accounts')
      .select('account_no, arrears, next_due_date, first_installment_due, assignments(caller_id)')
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
        arrears: Number(r.arrears ?? 0),
        next_due_date: r.next_due_date,
        first_installment_due: r.first_installment_due ?? null,
        caller_id: assignment?.caller_id ?? null,
      })
    }
    if (!data || data.length < PAGE) break
  }
  return rows
}

/** Active callers, by username. */
async function loadActiveCallers(): Promise<DashCaller[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name')
    .eq('role', 'caller')
    .eq('active', true)
    .order('username')
  if (error) throw new Error(error.message)
  return (data ?? []) as DashCaller[]
}

/** The latest upload, or null if nothing was ever uploaded. */
async function loadLastUpload(): Promise<LastUpload | null> {
  const { data, error } = await supabase
    .from('uploads')
    .select('file_name, created_at, total_rows')
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw new Error(error.message)
  return (data?.[0] as LastUpload | undefined) ?? null
}

export async function loadDashboard(): Promise<{
  accounts: DashAccount[]
  callers: DashCaller[]
  lastUpload: LastUpload | null
}> {
  const [accounts, callers, lastUpload] = await Promise.all([loadAccounts(), loadActiveCallers(), loadLastUpload()])
  return { accounts, callers, lastUpload }
}