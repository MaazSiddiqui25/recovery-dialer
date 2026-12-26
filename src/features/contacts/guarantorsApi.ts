import { supabase } from '../../shared/lib/supabase'
import type { Database } from '../../types/database'
import { submitCall } from '../outcomes/unsentCalls'

// Y3b: guarantors (manual 5.3). Read directly (row-level security: only the caller's assigned
// accounts); added, edited and removed only through three database functions, which keep the history.
// A guarantor call is a new `calls` row with contact_type 'guarantor' and guarantor_id.

export type Guarantor = Database['public']['Tables']['guarantors']['Row']
type CallInsert = Database['public']['Tables']['calls']['Insert']

export const RELATIONS: { value: string; label: string }[] = [
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'brother', label: 'Brother' },
  { value: 'sister', label: 'Sister' },
  { value: 'spouse', label: 'Husband / wife' },
  { value: 'son', label: 'Son' },
  { value: 'relative', label: 'Other relative' },
  { value: 'friend', label: 'Friend' },
  { value: 'colleague', label: 'Colleague' },
  { value: 'other', label: 'Other' },
]

export function relationLabel(g: Pick<Guarantor, 'relation' | 'relation_note'>): string {
  if (g.relation === 'other') return g.relation_note || 'Other'
  return RELATIONS.find((r) => r.value === g.relation)?.label ?? g.relation
}

export type GuarantorOutcome = 'will_pay' | 'doesnt_know_customer' | 'wrong_number' | 'no_answer' | 'refused'

export const GUARANTOR_OUTCOMES: { value: GuarantorOutcome; label: string }[] = [
  { value: 'will_pay', label: 'Will pay / will tell customer' },
  { value: 'no_answer', label: 'No answer' },
  { value: 'refused', label: 'Refused' },
  { value: 'doesnt_know_customer', label: "Doesn't know customer" },
  { value: 'wrong_number', label: 'Wrong number' },
]

/** Active guarantors of one account, oldest first. */
export async function fetchGuarantors(accountNo: string): Promise<Guarantor[]> {
  const { data, error } = await supabase
    .from('guarantors')
    .select('*')
    .eq('account_no', accountNo)
    .eq('active', true)
    .order('added_at', { ascending: true })
  if (error) throw new Error(error.message)
  return (data ?? []) as Guarantor[]
}

export type GuarantorInput = { name: string; phone: string; relation: string; relationNote: string }

export async function addGuarantor(accountNo: string, g: GuarantorInput): Promise<void> {
  const { error } = await supabase.rpc('add_guarantor', {
    p_account_no: accountNo,
    p_name: g.name,
    p_phone: g.phone,
    p_relation: g.relation,
    p_relation_note: g.relationNote || undefined,
  })
  if (error) throw new Error(error.message)
}

export async function updateGuarantor(id: number, g: GuarantorInput): Promise<void> {
  const { error } = await supabase.rpc('update_guarantor', {
    p_guarantor_id: id,
    p_name: g.name,
    p_phone: g.phone,
    p_relation: g.relation,
    p_relation_note: g.relationNote || undefined,
  })
  if (error) throw new Error(error.message)
}

export async function removeGuarantor(id: number): Promise<void> {
  const { error } = await supabase.rpc('remove_guarantor', { p_guarantor_id: id })
  if (error) throw new Error(error.message)
}

export async function logGuarantorCall(input: {
  accountNo: string
  callerId: string
  guarantorId: number
  outcome: GuarantorOutcome
  note: string | null
  phoneDialed: string | null
  callStartedAt: string | null
  callbackAt?: string | null // Y2c: "remind me to call back" time (ISO), optional
}) {
  const row: CallInsert = {
    account_no: input.accountNo,
    caller_id: input.callerId,
    contact_type: 'guarantor',
    guarantor_id: input.guarantorId,
    outcome: input.outcome,
    note: input.note,
    phone_dialed: input.phoneDialed,
    call_started_at: input.callStartedAt,
    callback_at: input.callbackAt ?? null,
  }
  await submitCall(row) // M14b: sent in the background (outcomes/unsentCalls.ts)
}