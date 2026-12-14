import { supabase } from '../../shared/lib/supabase'

// M6 (Maaz, manual 5.12): a caller corrects the result of her own call. The only way to change a call
// is the correct_call() database function; it keeps the old values in call_corrections.

export type CallCorrection = {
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

/** Results a caller may pick when correcting (never repo_claim; WhatsApp rows can't be corrected). */
export const CORRECTABLE_OUTCOMES: Record<'customer' | 'guarantor', string[]> = {
  customer: ['promised', 'no_answer', 'blocked', 'paid', 'other'],
  guarantor: ['will_pay', 'doesnt_know_customer', 'wrong_number', 'no_answer', 'refused'],
}

export function canCorrect(c: { caller_id: string; contact_type: string; outcome: string }, userId: string | null) {
  return !!userId && c.caller_id === userId && c.outcome !== 'repo_claim' && (c.contact_type === 'customer' || c.contact_type === 'guarantor')
}

export async function correctCall(input: {
  callId: number
  outcome: string
  promisedAt: string | null // ISO, only for 'promised'
  note: string | null
  keepCallback: boolean
  reason: string
}) {
  const { error } = await supabase.rpc('correct_call', {
    p_call_id: input.callId,
    p_outcome: input.outcome,
    // the database types make these plain strings; null is allowed by the function
    p_promised_at: input.promisedAt as string,
    p_note: input.note as string,
    p_keep_callback: input.keepCallback,
    p_reason: input.reason,
  })
  if (error) throw new Error(error.message)
}

/** All corrections of one account's calls, oldest first, grouped by call id. */
export async function loadCorrections(accountNo: string): Promise<Map<number, CallCorrection[]>> {
  const { data, error } = await supabase
    .from('call_corrections')
    .select('*')
    .eq('account_no', accountNo)
    .order('corrected_at', { ascending: true })
    .order('id', { ascending: true })
  if (error) throw new Error(error.message)
  const byCall = new Map<number, CallCorrection[]>()
  for (const r of (data ?? []) as CallCorrection[]) {
    const list = byCall.get(r.call_id) ?? []
    list.push(r)
    byCall.set(r.call_id, list)
  }
  return byCall
}
