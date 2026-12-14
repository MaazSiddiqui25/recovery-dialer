// M4d-2 (Maaz): data for the Stats page (manual 5.10, section 9 M4d-2). Reads only.

import { supabase } from '../../shared/lib/supabase'
import { hasInstallmentThisMonth, monthStatus } from '../../shared/lib/dueDates'
import { loadDashboard } from './dashboardApi'

/** One row of caller_stats(p_from, p_to) (database function, admin only). */
export type CallerStats = {
  caller_id: string
  username: string
  full_name: string | null
  active: boolean
  calls_made: number
  customers_called: number
  picked_up: number
  promises_made: number
  promises_kept: number
  promises_broken: number
  promises_pending: number
  promises_replaced: number
  amount_recovered: number | null // null = not enough history for this range
  accounts_paid_in: number
  repo_claimed: number
  repo_confirmed: number
  repo_rejected: number
  repo_waiting: number
  timed_calls: number
  call_minutes_total: number
  call_minutes_avg: number | null
  calls_over_30: number
  history_from: string | null
  history_to: string | null
  paid_now: number // (5) worked out here with monthStatus, like the dashboard
  assigned_now: number
  corrections: number // M6: call corrections this caller saved in the range (manual 5.12)
}

const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v))

export async function loadStats(from: string, to: string, today: string): Promise<CallerStats[]> {
  const [{ data, error }, dash, confirmed, fixes] = await Promise.all([
    supabase.rpc('caller_stats', { p_from: from, p_to: to }),
    loadDashboard(),
    supabase.from('repo_status').select('account_no').eq('state', 'confirmed'),
    countCorrections(from, to),
  ])
  if (error) throw new Error(error.message)
  if (confirmed.error) throw new Error(confirmed.error.message)

  // (5) Paid now: assigned active accounts in Paid by monthStatus, confirmed repos left out (same as the dashboard).
  const confirmedSet = new Set((confirmed.data ?? []).map((r: { account_no: string }) => r.account_no))
  const paid = new Map<string, number>()
  const assigned = new Map<string, number>()
  for (const a of dash.accounts) {
    if (!a.caller_id || confirmedSet.has(a.account_no)) continue
    assigned.set(a.caller_id, (assigned.get(a.caller_id) ?? 0) + 1)
    if (hasInstallmentThisMonth(a, today) && monthStatus(a, today) === 'paid') {
      paid.set(a.caller_id, (paid.get(a.caller_id) ?? 0) + 1)
    }
  }

  type Row = Record<string, unknown>
  return ((data ?? []) as Row[]).map((r) => ({
    caller_id: r.caller_id as string,
    username: r.username as string,
    full_name: (r.full_name as string | null) ?? null,
    active: Boolean(r.active),
    calls_made: num(r.calls_made),
    customers_called: num(r.customers_called),
    picked_up: num(r.picked_up),
    promises_made: num(r.promises_made),
    promises_kept: num(r.promises_kept),
    promises_broken: num(r.promises_broken),
    promises_pending: num(r.promises_pending),
    promises_replaced: num(r.promises_replaced),
    amount_recovered: r.amount_recovered === null || r.amount_recovered === undefined ? null : Number(r.amount_recovered),
    accounts_paid_in: num(r.accounts_paid_in),
    repo_claimed: num(r.repo_claimed),
    repo_confirmed: num(r.repo_confirmed),
    repo_rejected: num(r.repo_rejected),
    repo_waiting: num(r.repo_waiting),
    timed_calls: num(r.timed_calls),
    call_minutes_total: num(r.call_minutes_total),
    call_minutes_avg: r.call_minutes_avg === null || r.call_minutes_avg === undefined ? null : Number(r.call_minutes_avg),
    calls_over_30: num(r.calls_over_30),
    history_from: (r.history_from as string | null) ?? null,
    history_to: (r.history_to as string | null) ?? null,
    paid_now: paid.get(r.caller_id as string) ?? 0,
    assigned_now: assigned.get(r.caller_id as string) ?? 0,
    corrections: fixes.get(r.caller_id as string) ?? 0,
  }))
}

/** M6: corrections saved from `from` to `to` (Karachi dates, inclusive), counted per caller. */
async function countCorrections(from: string, to: string): Promise<Map<string, number>> {
  const [y, m, d] = to.split('-').map(Number)
  const after = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
  const counts = new Map<string, number>()
  for (let start = 0; ; start += 1000) {
    const { data, error } = await supabase
      .from('call_corrections')
      .select('id, corrected_by')
      .gte('corrected_at', `${from}T00:00:00+05:00`)
      .lt('corrected_at', `${after}T00:00:00+05:00`)
      .order('id')
      .range(start, start + 999)
    if (error) throw new Error(error.message)
    for (const r of data ?? []) counts.set(r.corrected_by, (counts.get(r.corrected_by) ?? 0) + 1)
    if (!data || data.length < 1000) break
  }
  return counts
}