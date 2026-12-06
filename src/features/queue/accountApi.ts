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

export async function fetchRecentCalls(accountNo: string, limit = 5): Promise<Call[]> {
  const { data, error } = await supabase
    .from('calls')
    .select('*')
    .eq('account_no', accountNo)
    .order('logged_at', { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return (data ?? []) as Call[]
}