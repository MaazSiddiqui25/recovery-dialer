// M10 (Maaz): data for the customer list /admin/customer-list (opened from the dashboard's numbers).
// Same rules as the dashboard (manual 5.9), so the list always has exactly as many rows as the number
// that was tapped: active accounts, confirmed repos left out, groups by monthStatus with new sales apart.

import { supabase } from '../../shared/lib/supabase'
import { hasInstallmentThisMonth, monthStatus } from '../../shared/lib/dueDates'

export type ListGroup = 'due_today' | 'unpaid' | 'due_later' | 'paid' | 'new_sales'
export type ListStatus = ListGroup | 'behind' | 'all'

export type ListCustomer = {
  account_no: string
  customer_name: string | null
  arrears: number
  installment_amount: number | null
  next_due_date: string | null
  first_installment_due: string | null
  caller_id: string | null
  group: ListGroup
  last_call: { logged_at: string; outcome: string; contact_type: string; caller_id: string } | null
  last_promise_at: string | null // promised_at of the latest promised call
}

export type ListCaller = { id: string; username: string; full_name: string | null; active: boolean }

const PAGE = 1000

export function groupOf(
  a: { arrears: number; next_due_date: string | null; first_installment_due: string | null },
  today: string,
): ListGroup {
  return hasInstallmentThisMonth(a, today) ? monthStatus(a, today) : 'new_sales'
}

export function matches(c: ListCustomer, status: ListStatus): boolean {
  if (status === 'all') return true
  if (status === 'behind') return c.arrears > 0
  return c.group === status
}

type AccRow = {
  account_no: string
  customer_name: string | null
  arrears: number | null
  installment_amount: number | null
  next_due_date: string | null
  first_installment_due: string | null
  assignments: { caller_id: string } | { caller_id: string }[] | null
}

/**
 * Customers of one caller (ownerName = username), of nobody ('unassigned'), or everyone (''), with
 * their group, last customer / guarantor call and latest promise. Confirmed repos are left out.
 */
export async function loadCustomerList(
  ownerName: string,
  today: string,
): Promise<{ customers: ListCustomer[]; callers: ListCaller[] }> {
  const [accRows, repo, callers] = await Promise.all(
    [
      (async () => {
        const rows: AccRow[] = []
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await supabase
            .from('accounts')
            .select(
              'account_no, customer_name, arrears, installment_amount, next_due_date, first_installment_due, assignments(caller_id)',
            )
            .eq('is_active', true)
            .order('account_no')
            .range(from, from + PAGE - 1)
          if (error) throw new Error(error.message)
          rows.push(...((data ?? []) as unknown as AccRow[]))
          if (!data || data.length < PAGE) break
        }
        return rows
      })(),
      (async () => {
        const { data, error } = await supabase.from('repo_status').select('account_no').eq('state', 'confirmed')
        if (error) throw new Error(error.message)
        return new Set((data ?? []).map((r: { account_no: string }) => r.account_no))
      })(),
      (async () => {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, username, full_name, active')
          .eq('role', 'caller')
          .order('username')
        if (error) throw new Error(error.message)
        return (data ?? []) as ListCaller[]
      })(),
    ] as const,
  )

  const owner: string | null | undefined =
    ownerName === '' ? undefined : ownerName === 'unassigned' ? null : (callers.find((c) => c.username === ownerName)?.id ?? '?')
  const customers: ListCustomer[] = []
  for (const r of accRows) {
    if (repo.has(r.account_no)) continue
    const a = Array.isArray(r.assignments) ? r.assignments[0] : r.assignments
    const callerId = a?.caller_id ?? null
    if (owner !== undefined && callerId !== owner) continue
    const arrears = Number(r.arrears ?? 0)
    customers.push({
      account_no: r.account_no,
      customer_name: r.customer_name,
      arrears,
      installment_amount: r.installment_amount,
      next_due_date: r.next_due_date,
      first_installment_due: r.first_installment_due,
      caller_id: callerId,
      group: groupOf({ arrears, next_due_date: r.next_due_date, first_installment_due: r.first_installment_due }, today),
      last_call: null,
      last_promise_at: null,
    })
  }

  // Last call and latest promise, only for these customers (a caller has ~180).
  const byNo = new Map(customers.map((c) => [c.account_no, c]))
  const nos = [...byNo.keys()]
  for (let i = 0; i < nos.length; i += 100) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from('calls')
        .select('account_no, logged_at, outcome, contact_type, caller_id, promised_at')
        .in('account_no', nos.slice(i, i + 100))
        .in('contact_type', ['customer', 'guarantor'])
        .neq('outcome', 'repo_claim')
        .order('logged_at', { ascending: false })
        .order('id', { ascending: false })
        .range(from, from + PAGE - 1)
      if (error) throw new Error(error.message)
      for (const c of data ?? []) {
        const row = byNo.get(c.account_no)
        if (!row) continue
        if (!row.last_call) row.last_call = { logged_at: c.logged_at, outcome: c.outcome, contact_type: c.contact_type, caller_id: c.caller_id }
        if (!row.last_promise_at && c.outcome === 'promised' && c.promised_at) row.last_promise_at = c.promised_at
      }
      if (!data || data.length < PAGE) break
    }
  }
  return { customers, callers }
}
