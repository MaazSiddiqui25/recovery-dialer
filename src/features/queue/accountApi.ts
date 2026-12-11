import { supabase } from '../../shared/lib/supabase'
import type { Database } from '../../types/database'

export type Account = Database['public']['Tables']['accounts']['Row']
export type Call = Database['public']['Tables']['calls']['Row']

// Row-level security means a caller only gets accounts assigned to them;
// anyone else's account comes back as null.
export async function fetchAccount(accountNo: string): Promise<Account | null> {
  const { data, error } = await supabase.from('accounts').select('*').eq('account_no', accountNo).maybeSingle()
  if (error) throw new Error(error.message)
  return data as Account | null
}

/** Calls for one account, newest first. Includes calls by earlier callers (M0 row-level security allows it). */
export async function fetchCalls(accountNo: string, limit?: number): Promise<Call[]> {
  let query = supabase
    .from('calls')
    .select('*')
    .eq('account_no', accountNo)
    .order('logged_at', { ascending: false })
    .order('id', { ascending: false })
  if (limit) query = query.limit(limit)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return (data ?? []) as Call[]
}