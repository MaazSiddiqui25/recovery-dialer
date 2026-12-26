import { supabase } from '../../shared/lib/supabase'
import { recordAppEvent } from '../../shared/lib/requestErrors'
import type { Account, Call } from './accountApi'
import type { AccountPhone } from '../contacts/phonesApi'
import type { Guarantor } from '../contacts/guarantorsApi'
import type { CallCorrection } from '../outcomes/correctionsApi'
import type { RepoStatus, RepoStep } from '../repo/claimApi'

// M14 (Maaz, manual 5.16): everything the customer card shows, in ONE request (database function
// caller_card) instead of about ten. Row-level security applies exactly as before (security invoker).
// The last data of each opened customer is kept in memory for this session, so opening the same
// customer again is instant (and refreshed in the background).

/** The card shows this many calls; caller_card sends one more to tell whether there are more. */
export const CARD_CALLS = 20

export type CardData = {
  account: Account
  phones: AccountPhone[] // added numbers and status changes, newest first
  guarantors: Guarantor[] // all, incl. removed (active = false), oldest first
  calls: Call[] // latest CARD_CALLS, newest first
  hasMoreCalls: boolean
  corrections: Map<number, CallCorrection[]> // by call id, oldest first
  repoStatus: RepoStatus | null
  repoSteps: RepoStep[] // newest first
  templates: { whatsapp_reminder?: string; whatsapp_guarantor?: string }
}

type RawCard = {
  account: Account
  phones: AccountPhone[]
  guarantors: Guarantor[]
  calls: Call[]
  corrections: CallCorrection[]
  repo_status: RepoStatus | null
  repo_events: RepoStep[]
  templates: Record<string, string> | null
}

const memory = new Map<string, CardData>() // key: userId + account

/** The card from this session's memory (null if not opened yet in this session). */
export function rememberedCard(userId: string | null, accountNo: string): CardData | null {
  return userId ? (memory.get(`${userId}|${accountNo}`) ?? null) : null
}

/** Called on sign-out. */
export function forgetCards() {
  memory.clear()
}

/** Loads the whole card. null = the account doesn't exist or isn't assigned to this caller. */
export async function fetchCard(userId: string | null, accountNo: string): Promise<CardData | null> {
  const started = performance.now()
  const { data, error } = await supabase.rpc('caller_card', { p_account_no: accountNo })
  if (error) throw new Error(error.message)
  recordAppEvent('card_load', null, Math.round(performance.now() - started))
  if (!data) {
    if (userId) memory.delete(`${userId}|${accountNo}`)
    return null
  }
  const raw = data as unknown as RawCard
  const corrections = new Map<number, CallCorrection[]>()
  for (const r of raw.corrections ?? []) {
    const list = corrections.get(r.call_id) ?? []
    list.push(r)
    corrections.set(r.call_id, list)
  }
  const calls = raw.calls ?? []
  const card: CardData = {
    account: raw.account,
    phones: raw.phones ?? [],
    guarantors: raw.guarantors ?? [],
    calls: calls.slice(0, CARD_CALLS),
    hasMoreCalls: calls.length > CARD_CALLS,
    corrections,
    repoStatus: raw.repo_status ?? null,
    repoSteps: raw.repo_events ?? [],
    templates: {
      whatsapp_reminder: raw.templates?.whatsapp_reminder || undefined,
      whatsapp_guarantor: raw.templates?.whatsapp_guarantor || undefined,
    },
  }
  if (userId) memory.set(`${userId}|${accountNo}`, card)
  return card
}
