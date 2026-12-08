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

// ---- M3b-dash / M4a-dash: repo and activity parts of the dashboard (manual 5.9 sections 3–5) ----

export type RepoMini = { account_no: string; state: 'potential' | 'forwarded' | 'confirmed' | 'rejected'; set_at: string }

export type Activity = {
  caller_id: string
  username: string
  full_name: string | null
  last_seen_at: string | null
  calls_today: number
  first_call_at: string | null
  last_call_at: string | null
  promises_today: number
}

/** Current repo state of every account that has one. */
async function loadRepoStates(): Promise<RepoMini[]> {
  const { data, error } = await supabase.from('repo_status').select('account_no, state, set_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as RepoMini[]
}

/** Repos confirmed this Karachi month (caller claims confirmed + repos added by admin). */
async function countConfirmedThisMonth(monthStartIso: string): Promise<number> {
  const { count, error } = await supabase
    .from('repo_events')
    .select('id', { count: 'exact', head: true })
    .in('event', ['confirmed', 'admin_added'])
    .gte('created_at', monthStartIso)
  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Last seen + today's calls per active caller (M4a function, admin only). */
async function loadActivity(): Promise<Activity[]> {
  const { data, error } = await supabase.rpc('caller_activity_today')
  if (error) throw new Error(error.message)
  return ((data ?? []) as Activity[]).map((a) => ({
    ...a,
    calls_today: Number(a.calls_today ?? 0),
    promises_today: Number(a.promises_today ?? 0),
  }))
}

/**
 * Promises due today: accounts whose LATEST promised call has promised_at on today's Karachi date
 * (an older promise replaced by a newer one doesn't count). Reads promised calls 1000 at a time.
 */
async function countPromisesDueToday(today: string): Promise<number> {
  const latest = new Map<string, string>() // account_no -> promised_at of its latest promise
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('calls')
      .select('account_no, promised_at')
      .eq('outcome', 'promised')
      .not('promised_at', 'is', null)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    for (const r of data ?? []) {
      if (!latest.has(r.account_no)) latest.set(r.account_no, r.promised_at as string)
    }
    if (!data || data.length < PAGE) break
  }
  const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' })
  let n = 0
  for (const p of latest.values()) if (dayFmt.format(new Date(p)) === today) n++
  return n
}

/** Start of the Karachi month of `today` (YYYY-MM-DD) as an ISO timestamp. */
function karachiMonthStart(today: string): string {
  return `${today.slice(0, 7)}-01T00:00:00+05:00`
}

export async function loadRepoAndActivity(today: string): Promise<{
  repo: RepoMini[]
  confirmedThisMonth: number
  activity: Activity[]
  promisesDueToday: number
}> {
  const [repo, confirmedThisMonth, activity, promisesDueToday] = await Promise.all([
    loadRepoStates(),
    countConfirmedThisMonth(karachiMonthStart(today)),
    loadActivity(),
    countPromisesDueToday(today),
  ])
  return { repo, confirmedThisMonth, activity, promisesDueToday }
}