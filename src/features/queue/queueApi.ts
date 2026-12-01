import { supabase } from '../../shared/lib/supabase'
import type { Database } from '../../types/database'

export type QueueRow = Database['public']['Views']['caller_queue']['Row']

// Row-level security + the view's auth.uid() filter mean this only
// ever returns the logged-in caller's own accounts.
export async function fetchQueue(): Promise<QueueRow[]> {
  const { data, error } = await supabase.from('caller_queue').select('*')
  if (error) throw new Error(error.message)
  return (data ?? []) as QueueRow[]
}