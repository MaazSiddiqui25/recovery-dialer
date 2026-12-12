import { supabase } from '../../shared/lib/supabase'
import type { Database } from '../../types/database'

// Y3a: alternate customer numbers (manual 5.3). The tables are read directly (row-level security:
// a caller only gets rows of their assigned accounts) and written only through two database functions.

export type AccountPhone = Database['public']['Tables']['account_phones']['Row']
export type PhoneStatus = Database['public']['Enums']['phone_status']

/** Numbers that callers added, or whose status was changed, for one account. Newest first. */
export async function fetchAccountPhones(accountNo: string): Promise<AccountPhone[]> {
  const { data, error } = await supabase
    .from('account_phones')
    .select('*')
    .eq('account_no', accountNo)
    .order('added_at', { ascending: false })
    .order('id', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as AccountPhone[]
}

export async function addAccountPhone(accountNo: string, phone: string, note: string | null): Promise<void> {
  const { error } = await supabase.rpc('add_account_phone', {
    p_account_no: accountNo,
    p_phone: phone,
    p_note: note ?? undefined,
  })
  if (error) throw new Error(error.message)
}

export async function setPhoneStatus(accountNo: string, phone: string, status: PhoneStatus): Promise<void> {
  const { error } = await supabase.rpc('set_phone_status', {
    p_account_no: accountNo,
    p_phone: phone,
    p_status: status,
  })
  if (error) throw new Error(error.message)
}