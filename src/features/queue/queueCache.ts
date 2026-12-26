import type { QueueRow } from './queueApi'

// M14 (Maaz, manual 5.16): the phone keeps the caller's last queue, so the queue (and the top of a
// customer card) shows at once and is updated in the background. One copy per user; only the
// logged-in caller's copy is ever read. A normal sign-out deletes all copies (forgetQueueCaches).

const PREFIX = 'recovery-dialer:queue-cache:'

export type QueueCache = { rows: QueueRow[]; savedAt: string }

export function readQueueCache(userId: string | null | undefined): QueueCache | null {
  if (!userId) return null
  try {
    const raw = localStorage.getItem(PREFIX + userId)
    if (!raw) return null
    const data = JSON.parse(raw) as QueueCache
    return Array.isArray(data.rows) && typeof data.savedAt === 'string' ? data : null
  } catch {
    return null
  }
}

export function writeQueueCache(userId: string | null | undefined, rows: QueueRow[]): string {
  const savedAt = new Date().toISOString()
  if (!userId) return savedAt
  try {
    localStorage.setItem(PREFIX + userId, JSON.stringify({ rows, savedAt } satisfies QueueCache))
  } catch {
    // storage full or blocked: the queue still works, just not instantly next time
  }
  return savedAt
}

/** The saved queue row of one customer (for the top of the card while it loads). */
export function cachedQueueRow(userId: string | null | undefined, accountNo: string): QueueRow | null {
  return readQueueCache(userId)?.rows.find((r) => r.account_no === accountNo) ?? null
}

export function forgetQueueCaches() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key?.startsWith(PREFIX)) localStorage.removeItem(key)
    }
  } catch {
    // nothing to do
  }
}
