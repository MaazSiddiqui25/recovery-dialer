import { submitCall } from './unsentCalls'
import type { Database } from '../../types/database'

// Y2a: one call outcome = one NEW row in `calls` (append-only; nothing is ever updated).
// Customer outcomes only (manual 5.1), never repo_claim (that comes only from RepoClaimButton).
// M14b: sent in the background (unsentCalls.ts); returns as soon as the result is on the phone.

type CallInsert = Database['public']['Tables']['calls']['Insert']

export type CustomerOutcome = 'promised' | 'no_answer' | 'blocked' | 'paid' | 'other'

export async function logCustomerCall(input: {
  accountNo: string
  callerId: string
  outcome: CustomerOutcome
  note: string | null
  promisedAt: string | null // ISO time, only for 'promised'
  phoneDialed: string | null
  callStartedAt: string | null // ISO time when Call was tapped (approx call time)
  callbackAt?: string | null // Y2c: "remind me to call back" time (ISO), optional
}) {
  const row: CallInsert = {
    account_no: input.accountNo,
    caller_id: input.callerId,
    contact_type: 'customer',
    outcome: input.outcome,
    note: input.note,
    promised_at: input.promisedAt,
    phone_dialed: input.phoneDialed,
    call_started_at: input.callStartedAt,
    callback_at: input.callbackAt ?? null,
  }
  await submitCall(row)
}