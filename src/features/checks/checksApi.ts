// M7a (Maaz): data for the Checks page /admin/checks and the Checks table on Stats (manual 5.13).
// Reads only. The app can't prove a call happened; these lists make fake or skipped work easy to spot.
// Every list leaves confirmed repos out and uses the current (corrected) values of each call.

import { supabase } from '../../shared/lib/supabase'
import { hasInstallmentThisMonth, karachiToday, monthStatus } from '../../shared/lib/dueDates'
import type { MonthStatus } from '../../shared/lib/dueDates'

export const QUICK_SECONDS = 15 // a talked result saved sooner than this after the Call tap is "too quick"
export const NOT_CALLED_DAYS = 7
export const STUCK_CALLS = 5 // the last N calls all no answer / blocked / wrong number
export const STUCK_WINDOW_DAYS = 60
export const PAID_UPLOADS_NEEDED = 2 // uploads after the "paid" call before it can count as not seen

/** Results that mean the caller talked to someone (no answer / blocked / wrong number are quick by nature). */
export const TALKED = new Set(['promised', 'paid', 'other', 'will_pay', 'doesnt_know_customer', 'refused'])
const DEAD_END = new Set(['no_answer', 'blocked', 'wrong_number'])

const PAGE = 1000
const DAY_MS = 24 * 60 * 60 * 1000
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' })
const karachiDay = (iso: string) => dayFmt.format(new Date(iso))
const dayStart = (d: string) => `${d}T00:00:00+05:00`
function nextDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10)
}
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

export type CheckCaller = { id: string; username: string; full_name: string | null; active: boolean }

export type QuickRow = {
  id: number
  logged_at: string
  caller_id: string
  account_no: string
  customer_name: string | null
  contact_type: string
  outcome: string
  seconds: number
  note: string | null
}

export type NotCalledRow = {
  account_no: string
  customer_name: string | null
  caller_id: string
  status: MonthStatus
  behind: boolean
  arrears: number
  last_call_at: string | null // null = never called
  days: number | null
}

export type StuckRow = {
  account_no: string
  customer_name: string | null
  caller_id: string
  arrears: number
  calls: { logged_at: string; outcome: string; contact_type: string }[] // newest first
  tried_guarantor: boolean
}

export type PaidState = 'seen' | 'not_seen' | 'waiting' | 'cant_check'

export type PaidRow = {
  id: number
  logged_at: string
  caller_id: string
  account_no: string
  customer_name: string | null
  note: string | null
  state: PaidState
  before_balance: number | null
  latest_balance: number | null
  uploads_after: number
}

export type SpotResult = 'confirmed' | 'not_called' | 'different_answer' | 'unreachable'

export type SpotRow = {
  id: number
  call_id: number
  account_no: string
  caller_id: string
  check_date: string
  result: SpotResult | null
  note: string | null
  checked_at: string | null
  customer_name: string | null
  phones: string[] // OMS numbers of the account
  call: {
    logged_at: string
    contact_type: string
    outcome: string
    promised_at: string | null
    phone_dialed: string | null
    note: string | null
  } | null
}

export type CallerCounts = {
  quick: number
  quick_of: number // talked results with a Call tap in the range
  paid_unseen: number
  paid_checked: number // seen + not_seen
  not_called: number
  stuck: number
  spot_failed: number // M7b: not_called + different_answer
  spot_checked: number // checked, except unreachable
}

export type ChecksData = {
  callers: CheckCaller[]
  quick: QuickRow[]
  quickOf: Map<string, number>
  notCalled: NotCalledRow[]
  stuck: StuckRow[]
  paid: PaidRow[]
  spot: SpotRow[]
}

async function pageAll<T>(make: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = []
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await make(start, start + PAGE - 1)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < PAGE) break
  }
  return rows
}

async function loadCallers(): Promise<CheckCaller[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, active')
    .eq('role', 'caller')
    .order('username')
  if (error) throw new Error(error.message)
  return (data ?? []) as CheckCaller[]
}

async function loadConfirmedRepos(): Promise<Set<string>> {
  const { data, error } = await supabase.from('repo_status').select('account_no').eq('state', 'confirmed')
  if (error) throw new Error(error.message)
  return new Set((data ?? []).map((r: { account_no: string }) => r.account_no))
}

type NowAccount = {
  account_no: string
  customer_name: string | null
  arrears: number | null
  next_due_date: string | null
  first_installment_due: string | null
  caller_id: string
}

/** Active, assigned accounts with their current caller (confirmed repos left out). */
async function loadAssignedAccounts(confirmed: Set<string>): Promise<NowAccount[]> {
  const [accounts, assignments] = await Promise.all([
    pageAll<Omit<NowAccount, 'caller_id'>>((a, b) =>
      supabase
        .from('accounts')
        .select('account_no, customer_name, arrears, next_due_date, first_installment_due')
        .eq('is_active', true)
        .order('account_no')
        .range(a, b),
    ),
    pageAll<{ account_no: string; caller_id: string }>((a, b) =>
      supabase.from('assignments').select('account_no, caller_id').order('account_no').range(a, b),
    ),
  ])
  const holder = new Map(assignments.map((r) => [r.account_no, r.caller_id]))
  return accounts
    .filter((a) => holder.has(a.account_no) && !confirmed.has(a.account_no))
    .map((a) => ({ ...a, caller_id: holder.get(a.account_no)! }))
}

type RecentCall = { id: number; account_no: string; contact_type: string; outcome: string; logged_at: string }

/** Customer / guarantor calls (no repo claims) since a time, newest first. */
async function loadCallsSince(sinceIso: string): Promise<RecentCall[]> {
  return pageAll<RecentCall>((a, b) =>
    supabase
      .from('calls')
      .select('id, account_no, contact_type, outcome, logged_at')
      .in('contact_type', ['customer', 'guarantor'])
      .neq('outcome', 'repo_claim')
      .gte('logged_at', sinceIso)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(a, b),
  )
}

/** Latest customer / guarantor call (no repo claims) of each listed account, any age. */
async function loadLastCallOf(accountNos: string[]): Promise<Map<string, string>> {
  const last = new Map<string, string>()
  for (let i = 0; i < accountNos.length; i += 100) {
    const rows = await pageAll<{ account_no: string; logged_at: string }>((a, b) =>
      supabase
        .from('calls')
        .select('account_no, logged_at')
        .in('account_no', accountNos.slice(i, i + 100))
        .in('contact_type', ['customer', 'guarantor'])
        .neq('outcome', 'repo_claim')
        .order('logged_at', { ascending: false })
        .range(a, b),
    )
    for (const r of rows) if (!last.has(r.account_no)) last.set(r.account_no, r.logged_at)
  }
  return last
}

/** Status for the "now" lists. */
function statusOf(a: NowAccount, today: string): MonthStatus {
  return monthStatus({ arrears: a.arrears ?? 0, next_due_date: a.next_due_date, first_installment_due: a.first_installment_due }, today)
}

function notCalledList(accounts: NowAccount[], recent: RecentCall[], older: Map<string, string>, today: string): NotCalledRow[] {
  const latest = new Map<string, string>()
  for (const c of recent) if (!latest.has(c.account_no)) latest.set(c.account_no, c.logged_at)
  const now = Date.now()
  const rows: NotCalledRow[] = []
  for (const a of accounts) {
    const dueAcc = { arrears: a.arrears ?? 0, next_due_date: a.next_due_date, first_installment_due: a.first_installment_due }
    const status = statusOf(a, today)
    const behind = (a.arrears ?? 0) > 0
    const eligible =
      status === 'due_today' || status === 'unpaid' || (status === 'due_later' && behind && hasInstallmentThisMonth(dueAcc, today))
    if (!eligible) continue
    const last = latest.get(a.account_no) ?? older.get(a.account_no) ?? null
    const days = last ? Math.floor((now - new Date(last).getTime()) / DAY_MS) : null
    if (days !== null && days < NOT_CALLED_DAYS) continue
    rows.push({
      account_no: a.account_no,
      customer_name: a.customer_name,
      caller_id: a.caller_id,
      status,
      behind,
      arrears: a.arrears ?? 0,
      last_call_at: last,
      days,
    })
  }
  const rank = (r: NotCalledRow) => (r.status === 'unpaid' ? 0 : r.status === 'due_today' ? 1 : 2)
  return rows.sort((x, y) => rank(x) - rank(y) || y.arrears - x.arrears)
}

function stuckList(accounts: NowAccount[], recent: RecentCall[], today: string): StuckRow[] {
  const since = Date.now() - STUCK_WINDOW_DAYS * DAY_MS
  const byAccount = new Map<string, RecentCall[]>()
  for (const c of recent) {
    if (new Date(c.logged_at).getTime() < since) continue
    const list = byAccount.get(c.account_no) ?? []
    if (list.length < STUCK_CALLS) list.push(c) // recent is newest first
    byAccount.set(c.account_no, list)
  }
  const rows: StuckRow[] = []
  for (const a of accounts) {
    if (statusOf(a, today) === 'paid') continue
    const calls = byAccount.get(a.account_no) ?? []
    if (calls.length < STUCK_CALLS || !calls.every((c) => DEAD_END.has(c.outcome))) continue
    rows.push({
      account_no: a.account_no,
      customer_name: a.customer_name,
      caller_id: a.caller_id,
      arrears: a.arrears ?? 0,
      calls: calls.map((c) => ({ logged_at: c.logged_at, outcome: c.outcome, contact_type: c.contact_type })),
      tried_guarantor: calls.some((c) => c.contact_type === 'guarantor'),
    })
  }
  return rows.sort((x, y) => y.arrears - x.arrears)
}

type RangeCall = {
  id: number
  logged_at: string
  call_started_at: string | null
  caller_id: string
  account_no: string
  contact_type: string
  outcome: string
  note: string | null
  accounts: { customer_name: string | null } | { customer_name: string | null }[] | null
}

/** Customer / guarantor calls logged in the range (Karachi days), no repo claims. */
async function loadRangeCalls(from: string, to: string): Promise<RangeCall[]> {
  return pageAll<RangeCall>((a, b) =>
    supabase
      .from('calls')
      .select('id, logged_at, call_started_at, caller_id, account_no, contact_type, outcome, note, accounts(customer_name)')
      .in('contact_type', ['customer', 'guarantor'])
      .neq('outcome', 'repo_claim')
      .gte('logged_at', dayStart(from))
      .lt('logged_at', dayStart(nextDay(to)))
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(a, b),
  )
}

function quickList(calls: RangeCall[], confirmed: Set<string>): { rows: QuickRow[]; of: Map<string, number> } {
  const rows: QuickRow[] = []
  const of = new Map<string, number>()
  for (const c of calls) {
    if (!c.call_started_at || !TALKED.has(c.outcome) || confirmed.has(c.account_no)) continue
    const seconds = Math.round((new Date(c.logged_at).getTime() - new Date(c.call_started_at).getTime()) / 1000)
    if (seconds < 0) continue
    of.set(c.caller_id, (of.get(c.caller_id) ?? 0) + 1)
    if (seconds >= QUICK_SECONDS) continue
    rows.push({
      id: c.id,
      logged_at: c.logged_at,
      caller_id: c.caller_id,
      account_no: c.account_no,
      customer_name: one(c.accounts)?.customer_name ?? null,
      contact_type: c.contact_type,
      outcome: c.outcome,
      seconds,
      note: c.note,
    })
  }
  return { rows, of }
}

type Snap = { account_no: string; snapshot_date: string; remaining_balance: number | null; is_active: boolean }

async function paidList(calls: RangeCall[], confirmed: Set<string>): Promise<PaidRow[]> {
  const paid = calls.filter((c) => c.contact_type === 'customer' && c.outcome === 'paid' && !confirmed.has(c.account_no))
  if (paid.length === 0) return []
  const nos = [...new Set(paid.map((c) => c.account_no))]
  const snaps = new Map<string, Snap[]>()
  for (let i = 0; i < nos.length; i += 100) {
    const rows = await pageAll<Snap>((a, b) =>
      supabase
        .from('account_snapshots')
        .select('account_no, snapshot_date, remaining_balance, is_active')
        .in('account_no', nos.slice(i, i + 100))
        .order('snapshot_date')
        .range(a, b),
    )
    for (const s of rows) {
      const list = snaps.get(s.account_no) ?? []
      list.push(s)
      snaps.set(s.account_no, list)
    }
  }
  const order: Record<PaidState, number> = { not_seen: 0, waiting: 1, cant_check: 2, seen: 3 }
  return paid
    .map((c): PaidRow => {
      const day = karachiDay(c.logged_at)
      const list = snaps.get(c.account_no) ?? []
      const before = [...list].reverse().find((s) => s.snapshot_date <= day) ?? null
      const after = list.filter((s) => s.snapshot_date > day)
      let state: PaidState
      if (!before || before.remaining_balance === null) state = 'cant_check'
      else if (
        after.some((s) => !s.is_active || (s.remaining_balance !== null && s.remaining_balance < before.remaining_balance!))
      )
        state = 'seen'
      else if (after.length >= PAID_UPLOADS_NEEDED) state = 'not_seen'
      else state = 'waiting'
      return {
        id: c.id,
        logged_at: c.logged_at,
        caller_id: c.caller_id,
        account_no: c.account_no,
        customer_name: one(c.accounts)?.customer_name ?? null,
        note: c.note,
        state,
        before_balance: before?.remaining_balance ?? null,
        latest_balance: after.length ? after[after.length - 1].remaining_balance : null,
        uploads_after: after.length,
      }
    })
    .sort((x, y) => order[x.state] - order[y.state] || y.logged_at.localeCompare(x.logged_at))
}

/** Everything the Checks page and the Stats table need. from / to = Karachi dates for the range lists. */
export async function loadChecks(from: string, to: string): Promise<ChecksData> {
  const today = karachiToday()
  const confirmed = await loadConfirmedRepos()
  const sinceIso = new Date(Date.now() - Math.max(STUCK_WINDOW_DAYS, 90) * DAY_MS).toISOString()
  const [callers, accounts, recent, rangeCalls] = await Promise.all([
    loadCallers(),
    loadAssignedAccounts(confirmed),
    loadCallsSince(sinceIso),
    loadRangeCalls(from, to),
  ])
  const recentAccounts = new Set(recent.map((c) => c.account_no))
  const older = await loadLastCallOf(accounts.map((a) => a.account_no).filter((no) => !recentAccounts.has(no)))
  const quick = quickList(rangeCalls, confirmed)
  return {
    callers,
    quick: quick.rows,
    quickOf: quick.of,
    notCalled: notCalledList(accounts, recent, older, today),
    stuck: stuckList(accounts, recent, today),
    paid: await paidList(rangeCalls, confirmed),
    spot: await loadSpotChecks(from, to),
  }
}

// ---- M7b: spot-checks (manual 5.13 "M7b") ----

const SPOT_COLS =
  'id, call_id, account_no, caller_id, check_date, result, note, checked_at, calls(logged_at, contact_type, outcome, promised_at, phone_dialed, note), accounts(customer_name, phone, phone2)'

type SpotDb = Omit<SpotRow, 'customer_name' | 'phones' | 'call'> & {
  calls: SpotRow['call'] | SpotRow['call'][]
  accounts: { customer_name: string | null; phone: string | null; phone2: string | null } | null
}

/** Spot-checks picked for days in the range, plus older ones not checked yet. Newest day first. */
export async function loadSpotChecks(from: string, to: string): Promise<SpotRow[]> {
  const [inRange, open] = await Promise.all([
    pageAll<SpotDb>((a, b) =>
      supabase.from('call_checks').select(SPOT_COLS).gte('check_date', from).lte('check_date', to).order('id').range(a, b),
    ),
    pageAll<SpotDb>((a, b) =>
      supabase.from('call_checks').select(SPOT_COLS).lt('check_date', from).is('result', null).order('id').range(a, b),
    ),
  ])
  return [...inRange, ...open]
    .map((r) => {
      const acc = one(r.accounts as unknown as SpotDb['accounts'] | NonNullable<SpotDb['accounts']>[])
      return {
        id: r.id,
        call_id: r.call_id,
        account_no: r.account_no,
        caller_id: r.caller_id,
        check_date: r.check_date,
        result: r.result,
        note: r.note,
        checked_at: r.checked_at,
        customer_name: acc?.customer_name ?? null,
        phones: [acc?.phone, acc?.phone2].filter((p): p is string => !!p),
        call: one(r.calls as SpotRow['call'] | SpotRow['call'][]),
      }
    })
    .sort((x, y) => y.check_date.localeCompare(x.check_date) || x.id - y.id)
}

export async function pickSpotChecks(day: string, perCaller = 5): Promise<number> {
  const { data, error } = await supabase.rpc('pick_spot_checks', { p_day: day, p_per_caller: perCaller })
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

export async function recordSpotCheck(id: number, result: SpotResult, note: string | null) {
  const { error } = await supabase.rpc('record_spot_check', { p_check_id: id, p_result: result, p_note: note as string })
  if (error) throw new Error(error.message)
}

/** Per-caller numbers for the Stats page (same data as the Checks tabs, so both always agree). */
export function countByCaller(d: ChecksData): Map<string, CallerCounts> {
  const m = new Map<string, CallerCounts>()
  const get = (id: string) => {
    let c = m.get(id)
    if (!c) {
      c = { quick: 0, quick_of: 0, paid_unseen: 0, paid_checked: 0, not_called: 0, stuck: 0, spot_failed: 0, spot_checked: 0 }
      m.set(id, c)
    }
    return c
  }
  for (const [id, n] of d.quickOf) get(id).quick_of = n
  for (const r of d.quick) get(r.caller_id).quick++
  for (const r of d.paid) {
    if (r.state === 'not_seen') get(r.caller_id).paid_unseen++
    if (r.state === 'seen' || r.state === 'not_seen') get(r.caller_id).paid_checked++
  }
  for (const r of d.notCalled) get(r.caller_id).not_called++
  for (const r of d.stuck) get(r.caller_id).stuck++
  for (const r of d.spot) {
    if (!r.result || r.result === 'unreachable') continue
    // only days inside the range count (older unchecked rows are listed but have no result)
    get(r.caller_id).spot_checked++
    if (r.result === 'not_called' || r.result === 'different_answer') get(r.caller_id).spot_failed++
  }
  return m
}

export async function loadCheckCounts(from: string, to: string): Promise<{ callers: CheckCaller[]; counts: Map<string, CallerCounts> }> {
  const d = await loadChecks(from, to)
  return { callers: d.callers, counts: countByCaller(d) }
}
