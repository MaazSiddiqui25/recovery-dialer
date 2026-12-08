// M3c (Maaz): data for RepoClaimButton on the caller's customer card (manual section 6).
// Callers may read repo_status / repo_events of their assigned accounts (M0, M3a);
// claims go through the M3a function claim_repo.

import { supabase } from '../../shared/lib/supabase'

export type RepoState = 'potential' | 'forwarded' | 'confirmed' | 'rejected'

export type RepoStatus = {
  state: RepoState
  note: string | null
  admin_note: string | null
  set_at: string
}

export type RepoStep = {
  id: number
  event: 'claimed' | 'forwarded' | 'confirmed' | 'rejected' | 'admin_added'
  note: string | null
  actor_id: string
  created_at: string
}

/** The account's current repo state, or null when it never had a repo claim. */
export async function fetchRepoStatus(accountNo: string): Promise<RepoStatus | null> {
  const { data, error } = await supabase
    .from('repo_status')
    .select('state, note, admin_note, set_at')
    .eq('account_no', accountNo)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as RepoStatus | null) ?? null
}

/** Every repo step of the account, newest first. */
export async function fetchRepoSteps(accountNo: string): Promise<RepoStep[]> {
  const { data, error } = await supabase
    .from('repo_events')
    .select('id, event, note, actor_id, created_at')
    .eq('account_no', accountNo)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []) as RepoStep[]
}

/** Claim a repo with a reason (also adds a repo_claim row to the call history). */
export async function claimRepo(accountNo: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('claim_repo', { p_account_no: accountNo, p_reason: reason })
  if (error) throw new Error(error.message)
}