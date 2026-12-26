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

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' })
const karachiDay = (iso: string) => dayFmt.format(new Date(iso))

type LatestPromise = { account_no: string; promised_at: string; caller_id: string; logged_at: string }

/**
 * The LATEST promised call of every account (an older promise replaced by a newer one is dropped).
 * Reads promised calls 1000 at a time. Shared by the "Promises due today" tile and its list (M-home c),
 * so both always count the same accounts.
 */
async function loadLatestPromises(): Promise<LatestPromise[]> {
  const latest = new Map<string, LatestPromise>()
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('calls')
      .select('account_no, promised_at, caller_id, logged_at')
      .eq('outcome', 'promised')
      .not('promised_at', 'is', null)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    for (const r of data ?? []) {
      if (!latest.has(r.account_no)) latest.set(r.account_no, r as LatestPromise)
    }
    if (!data || data.length < PAGE) break
  }
  return [...latest.values()]
}

/**
 * Promises due today: accounts whose LATEST promised call has promised_at on today's Karachi date
 * (an older promise replaced by a newer one doesn't count).
 */
async function countPromisesDueToday(today: string): Promise<number> {
  return (await loadLatestPromises()).filter((p) => karachiDay(p.promised_at) === today).length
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
// ---- M-home c: the lists behind the "Today's activity" tiles (manual 5.9 "Today's activity lists") ----
// Each list uses exactly the rules of its tile, so its row count equals the tile's number.

export type TodayCall = {
  id: number
  logged_at: string
  call_started_at: string | null
  caller_id: string
  account_no: string
  customer_name: string | null
  contact_type: string
  outcome: string
  promised_at: string | null
  callback_at: string | null
  guarantor_name: string | null // guarantor calls only
  note: string | null
}

/** Start of a Karachi day (YYYY-MM-DD) as a timestamp, and the day after. */
const dayStart = (d: string) => `${d}T00:00:00+05:00`
function nextDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10)
}

type JoinedName = { customer_name: string | null } | null
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

/** Names of guarantors by id (removed ones included, so old calls still show a name). */
async function guarantorNames(ids: number[]): Promise<Map<number, string>> {
  const names = new Map<number, string>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from('guarantors').select('id, name').in('id', ids.slice(i, i + 200))
    if (error) throw new Error(error.message)
    for (const g of data ?? []) names.set(g.id, g.name)
  }
  return names
}

/**
 * Calls today (the "Calls today" tile, and "Promises made" = the promised ones among them):
 * customer and guarantor calls logged today (Karachi), by callers who are active now
 * (caller_activity_today() lists active callers only). repo_claim rows are included, like the tile.
 * Newest first.
 */
export async function loadTodayCalls(today: string, activeCallerIds: string[]): Promise<TodayCall[]> {
  if (activeCallerIds.length === 0) return []
  const rows: (TodayCall & { guarantor_id: number | null })[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('calls')
      .select(
        'id, logged_at, call_started_at, caller_id, account_no, contact_type, outcome, promised_at, callback_at, guarantor_id, note, accounts(customer_name)',
      )
      .gte('logged_at', dayStart(today))
      .lt('logged_at', dayStart(nextDay(today)))
      .in('contact_type', ['customer', 'guarantor'])
      .in('caller_id', activeCallerIds)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    for (const r of data ?? []) {
      const acc = one(r.accounts as unknown as JoinedName | JoinedName[])
      rows.push({
        id: r.id,
        logged_at: r.logged_at,
        call_started_at: r.call_started_at,
        caller_id: r.caller_id,
        account_no: r.account_no,
        customer_name: acc?.customer_name ?? null,
        contact_type: r.contact_type,
        outcome: r.outcome,
        promised_at: r.promised_at,
        callback_at: r.callback_at ?? null,
        guarantor_id: r.guarantor_id ?? null,
        guarantor_name: null,
        note: r.note,
      })
    }
    if (!data || data.length < PAGE) break
  }
  const gIds = [...new Set(rows.map((r) => r.guarantor_id).filter((g): g is number => g != null))]
  const gNames = gIds.length ? await guarantorNames(gIds) : new Map<number, string>()
  return rows.map(({ guarantor_id, ...r }) => ({
    ...r,
    guarantor_name: guarantor_id != null ? (gNames.get(guarantor_id) ?? '?') : null,
  }))
}

export type DueState = 'due_not_called' | 'not_due_yet' | 'called'

export type DuePromise = {
  account_no: string
  customer_name: string | null
  holder_name: string | null // the caller who holds the account now; null = unassigned
  promised_at: string
  state: DueState
  called_at: string | null // state 'called' only
  called_outcome: string | null
}

/**
 * Promises due today (same accounts as the tile), each with its state:
 * due_not_called = promise time has passed and no customer / guarantor call since;
 * not_due_yet = promise time is later today; called = a customer / guarantor call was logged after it
 * (WhatsApp and repo_claim rows don't count, same rule as the callers' Callbacks tab).
 * Order: due_not_called (oldest promise first), not_due_yet (earliest first), called (latest call first).
 */
export async function loadPromisesDue(today: string): Promise<DuePromise[]> {
  const due = (await loadLatestPromises()).filter((p) => karachiDay(p.promised_at) === today)
  if (due.length === 0) return []
  const nos = due.map((p) => p.account_no)

  const [accRes, asgRes, callRes] = await Promise.all([
    supabase.from('accounts').select('account_no, customer_name').in('account_no', nos),
    supabase.from('assignments').select('account_no, caller_id').in('account_no', nos),
    supabase
      .from('calls')
      .select('account_no, logged_at, outcome')
      .in('account_no', nos)
      .in('contact_type', ['customer', 'guarantor'])
      .neq('outcome', 'repo_claim')
      .gte('logged_at', dayStart(today))
      .order('logged_at', { ascending: false }),
  ])
  for (const r of [accRes, asgRes, callRes]) if (r.error) throw new Error(r.error.message)

  const holderIds = [...new Set((asgRes.data ?? []).map((r: { caller_id: string }) => r.caller_id))]
  const names = new Map<string, string>()
  if (holderIds.length) {
    const { data, error } = await supabase.from('profiles').select('id, username, full_name').in('id', holderIds)
    if (error) throw new Error(error.message)
    for (const p of data ?? []) names.set(p.id, p.full_name || p.username)
  }
  const nameOf = new Map<string, string | null>(
    (accRes.data ?? []).map((a: { account_no: string; customer_name: string | null }) => [a.account_no, a.customer_name]),
  )
  const holderOf = new Map<string, string>(
    (asgRes.data ?? []).map((a: { account_no: string; caller_id: string }) => [a.account_no, names.get(a.caller_id) ?? '?']),
  )
  const calls = (callRes.data ?? []) as { account_no: string; logged_at: string; outcome: string }[]

  const now = Date.now()
  const rows: DuePromise[] = due.map((p) => {
    const promised = new Date(p.promised_at).getTime()
    const after = calls.find((c) => c.account_no === p.account_no && new Date(c.logged_at).getTime() > promised)
    const state: DueState = after ? 'called' : promised > now ? 'not_due_yet' : 'due_not_called'
    return {
      account_no: p.account_no,
      customer_name: nameOf.get(p.account_no) ?? null,
      holder_name: holderOf.get(p.account_no) ?? null,
      promised_at: p.promised_at,
      state,
      called_at: after?.logged_at ?? null,
      called_outcome: after?.outcome ?? null,
    }
  })

  const rank: Record<DueState, number> = { due_not_called: 0, not_due_yet: 1, called: 2 }
  return rows.sort((a, b) => {
    if (a.state !== b.state) return rank[a.state] - rank[b.state]
    if (a.state === 'called') return (b.called_at ?? '').localeCompare(a.called_at ?? '')
    return a.promised_at.localeCompare(b.promised_at)
  })
}

// ---- M14 (Maaz, manual 5.16): "App speed · today" ----

export type AppSpeed = {
  user_id: string
  name: string
  queue_ms: number | null // typical (median) queue load
  card_ms: number | null // typical (median) customer card load
  save_ms: number | null // typical (median) save
  timeouts: number
  logins_expired: number
  unsent_retries: number
}

/** One row per user who used the app today (Pakistan time). */
export async function loadAppSpeed(): Promise<AppSpeed[]> {
  const { data, error } = await supabase.rpc('app_speed_today')
  if (error) throw new Error(error.message)
  return (data ?? []) as AppSpeed[]
}
