// M5 (Maaz): customer search and admin customer page (manual 5.11).
// Reads only, with the admin's existing row-level security (admin reads every table used here).
// The only write is changing the caller, through the existing assign_accounts / unassign_accounts (manual 5.6).

import { supabase } from '../../shared/lib/supabase'

const PAGE = 1000 // Supabase returns at most 1000 rows per request
export const SEARCH_LIMIT = 20

// ---------------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------------

export type SearchHit = {
  account_no: string
  customer_name: string | null
  is_active: boolean
  arrears: number | null
  next_due_date: string | null
  first_installment_due: string | null
  caller_name: string | null // null = unassigned
  repo_state: string | null
}

export type SearchResult = { hits: SearchHit[]; more: boolean }

/**
 * Digits of a typed phone number, made comparable with stored numbers (11 digits starting with 0):
 * keep digits only, then a leading 0092 / 92 becomes 0. "0300-123", "+92300123" and "300123" all
 * give a part of 03001234567. Returns '' when fewer than 3 digits are left.
 */
export function phoneDigits(text: string): string {
  let d = text.replace(/\D/g, '')
  if (d.startsWith('0092')) d = '0' + d.slice(4)
  else if (d.startsWith('92')) d = '0' + d.slice(2)
  return d.length >= 3 ? d : ''
}

/** Characters that would break a PostgREST `or(...)` filter or act as wildcards. */
const clean = (s: string) => s.replace(/[,()%*\\"]/g, ' ').trim()

const SEARCH_COLS = 'account_no, customer_name, is_active, arrears, next_due_date, first_installment_due'
type AccountMini = Omit<SearchHit, 'caller_name' | 'repo_state'>

/**
 * Customers whose account number, name, OMS phone / phone2 or caller-added number (account_phones,
 * any status) contains the typed text. Includes accounts no longer in the OMS export.
 * Up to 20 results, active first, then by name; `more` = there were more than 20.
 */
export async function searchCustomers(typed: string): Promise<SearchResult> {
  const text = clean(typed)
  if (text.length < 3) return { hits: [], more: false }
  const digits = phoneDigits(typed)

  const filters = [`account_no.ilike.%${text}%`, `customer_name.ilike.%${text}%`]
  if (digits) filters.push(`phone.ilike.%${digits}%`, `phone2.ilike.%${digits}%`)

  const [accRes, phoneRes] = await Promise.all([
    supabase
      .from('accounts')
      .select(SEARCH_COLS)
      .or(filters.join(','))
      .order('is_active', { ascending: false })
      .order('customer_name')
      .limit(SEARCH_LIMIT + 1),
    digits
      ? supabase.from('account_phones').select('account_no').ilike('phone', `%${digits}%`).limit(SEARCH_LIMIT + 1)
      : Promise.resolve({ data: [] as { account_no: string }[], error: null }),
  ])
  if (accRes.error) throw new Error(accRes.error.message)
  if (phoneRes.error) throw new Error(phoneRes.error.message)

  // Merge the two queries by account number.
  const byNo = new Map<string, AccountMini>()
  for (const a of (accRes.data ?? []) as AccountMini[]) byNo.set(a.account_no, a)
  const extraNos = [...new Set<string>((phoneRes.data ?? []).map((r: { account_no: string }) => r.account_no))].filter((n) => !byNo.has(n))
  if (extraNos.length > 0) {
    const { data, error } = await supabase.from('accounts').select(SEARCH_COLS).in('account_no', extraNos)
    if (error) throw new Error(error.message)
    for (const a of (data ?? []) as AccountMini[]) byNo.set(a.account_no, a)
  }

  const all = [...byNo.values()].sort(
    (a, b) =>
      Number(b.is_active) - Number(a.is_active) ||
      (a.customer_name ?? '').localeCompare(b.customer_name ?? '') ||
      a.account_no.localeCompare(b.account_no),
  )
  const more = all.length > SEARCH_LIMIT
  const shown = all.slice(0, SEARCH_LIMIT)
  if (shown.length === 0) return { hits: [], more: false }

  // Caller and repo state of the shown accounts.
  const nos = shown.map((a) => a.account_no)
  const [asgRes, repoRes] = await Promise.all([
    supabase.from('assignments').select('account_no, caller_id').in('account_no', nos),
    supabase.from('repo_status').select('account_no, state').in('account_no', nos),
  ])
  if (asgRes.error) throw new Error(asgRes.error.message)
  if (repoRes.error) throw new Error(repoRes.error.message)

  const callerIds = [...new Set<string>((asgRes.data ?? []).map((r: { caller_id: string }) => r.caller_id))]
  const names = new Map<string, string>()
  if (callerIds.length > 0) {
    const { data, error } = await supabase.from('profiles').select('id, username, full_name').in('id', callerIds)
    if (error) throw new Error(error.message)
    for (const p of data ?? []) names.set(p.id, p.full_name || p.username)
  }
  const callerOf = new Map<string, string>(
    (asgRes.data ?? []).map((r: { account_no: string; caller_id: string }) => [r.account_no, names.get(r.caller_id) ?? '?']),
  )
  const repoOf = new Map<string, string>(
    (repoRes.data ?? []).map((r: { account_no: string; state: string }) => [r.account_no, r.state]),
  )

  return {
    hits: shown.map((a) => ({
      ...a,
      caller_name: callerOf.get(a.account_no) ?? null,
      repo_state: repoOf.get(a.account_no) ?? null,
    })),
    more,
  }
}

// ---------------------------------------------------------------------------------------------
// Customer page
// ---------------------------------------------------------------------------------------------

export type Person = { id: string; username: string; full_name: string | null; role: string; active: boolean }

export type CustomerAccount = {
  account_no: string
  customer_name: string | null
  phone: string | null
  phone2: string | null
  branch: string | null
  dealer_name: string | null
  product_name: string | null // M11
  oms_status: string | null
  oms_comment: string | null
  installment_amount: number | null
  remaining_balance: number | null
  arrears: number | null
  next_due_date: string | null
  first_installment_due: string | null
  is_active: boolean
}

export type CustomerPhone = {
  phone: string
  source: string
  status: string
  note: string | null
  added_by: string
  added_at: string
}

export type CustomerGuarantor = {
  id: number
  name: string
  phone: string
  relation: string
  relation_note: string | null
  active: boolean
  added_by: string
  added_at: string
}

export type CustomerCall = {
  id: number
  logged_at: string
  call_started_at: string | null
  caller_id: string
  contact_type: string
  outcome: string
  promised_at: string | null
  callback_at: string | null
  guarantor_id: number | null
  phone_dialed: string | null
  note: string | null
}

export type CustomerRepo = { state: string; note: string | null; admin_note: string | null } | null
export type CustomerRepoEvent = { id: number; event: string; note: string | null; actor_id: string; created_at: string }
export type CustomerSnapshot = { snapshot_date: string; remaining_balance: number | null; is_active: boolean }

/** M6: one correction of a call (old and new values), manual 5.12. */
export type CustomerCorrection = {
  id: number
  call_id: number
  corrected_at: string
  corrected_by: string
  reason: string
  old_outcome: string
  old_promised_at: string | null
  old_callback_at: string | null
  old_note: string | null
  new_outcome: string
  new_promised_at: string | null
  new_callback_at: string | null
  new_note: string | null
}

export type CustomerData = {
  account: CustomerAccount
  callerId: string | null
  people: Map<string, Person> // every profile (callers + admins), for names
  phones: CustomerPhone[]
  guarantors: CustomerGuarantor[]
  calls: CustomerCall[] // newest first
  corrections: Map<number, CustomerCorrection[]> // by call id, oldest first (M6)
  repo: CustomerRepo
  repoEvents: CustomerRepoEvent[] // newest first
  snapshots: CustomerSnapshot[] // oldest first
  lastUploadAt: string | null
}

const ACCOUNT_COLS =
  'account_no, customer_name, phone, phone2, branch, dealer_name, product_name, oms_status, oms_comment, installment_amount, remaining_balance, arrears, next_due_date, first_installment_due, is_active'

/** Every call of the account, newest first, read 1000 at a time (no limit). */
async function loadCalls(accountNo: string): Promise<CustomerCall[]> {
  const rows: CustomerCall[] = []
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from('calls')
      .select(
        'id, logged_at, call_started_at, caller_id, contact_type, outcome, promised_at, callback_at, guarantor_id, phone_dialed, note',
      )
      .eq('account_no', accountNo)
      .order('logged_at', { ascending: false })
      .order('id', { ascending: false })
      .range(start, start + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...((data ?? []) as CustomerCall[]))
    if (!data || data.length < PAGE) break
  }
  return rows
}

/** Everything the customer page shows. Returns null for an unknown account number. */
export async function loadCustomer(accountNo: string): Promise<CustomerData | null> {
  const acc = await supabase.from('accounts').select(ACCOUNT_COLS).eq('account_no', accountNo).maybeSingle()
  if (acc.error) throw new Error(acc.error.message)
  if (!acc.data) return null

  const [asg, people, phones, guarantors, calls, repo, events, snaps, upload, fixes] = await Promise.all([
    supabase.from('assignments').select('caller_id').eq('account_no', accountNo).maybeSingle(),
    supabase.from('profiles').select('id, username, full_name, role, active').order('username'),
    supabase
      .from('account_phones')
      .select('phone, source, status, note, added_by, added_at')
      .eq('account_no', accountNo)
      .order('added_at', { ascending: false }),
    supabase
      .from('guarantors')
      .select('id, name, phone, relation, relation_note, active, added_by, added_at')
      .eq('account_no', accountNo)
      .order('added_at'),
    loadCalls(accountNo),
    supabase.from('repo_status').select('state, note, admin_note').eq('account_no', accountNo).maybeSingle(),
    supabase
      .from('repo_events')
      .select('id, event, note, actor_id, created_at')
      .eq('account_no', accountNo)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }),
    supabase
      .from('account_snapshots')
      .select('snapshot_date, remaining_balance, is_active')
      .eq('account_no', accountNo)
      .order('snapshot_date'),
    supabase.from('uploads').select('created_at').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    supabase
      .from('call_corrections')
      .select('*')
      .eq('account_no', accountNo)
      .order('corrected_at')
      .order('id'),
  ])
  for (const r of [asg, people, phones, guarantors, repo, events, snaps, upload, fixes]) {
    if (r.error) throw new Error(r.error.message)
  }

  return {
    account: acc.data as CustomerAccount,
    callerId: asg.data?.caller_id ?? null,
    people: new Map(((people.data ?? []) as Person[]).map((p) => [p.id, p])),
    phones: (phones.data ?? []) as CustomerPhone[],
    guarantors: (guarantors.data ?? []) as CustomerGuarantor[],
    calls,
    corrections: groupCorrections((fixes.data ?? []) as CustomerCorrection[]),
    repo: (repo.data as CustomerRepo) ?? null,
    repoEvents: (events.data ?? []) as CustomerRepoEvent[],
    snapshots: (snaps.data ?? []) as CustomerSnapshot[],
    lastUploadAt: upload.data?.created_at ?? null,
  }
}

function groupCorrections(rows: CustomerCorrection[]): Map<number, CustomerCorrection[]> {
  const byCall = new Map<number, CustomerCorrection[]>()
  for (const r of rows) {
    const list = byCall.get(r.call_id) ?? []
    list.push(r)
    byCall.set(r.call_id, list)
  }
  return byCall
}

/** Gives the account to a caller (callerId) or removes its caller (null). Uses the M2a functions. */
export async function setCaller(accountNo: string, callerId: string | null): Promise<void> {
  const { error } = callerId
    ? await supabase.rpc('assign_accounts', { p_account_nos: [accountNo], p_caller_id: callerId })
    : await supabase.rpc('unassign_accounts', { p_account_nos: [accountNo] })
  if (error) throw new Error(error.message)
}
