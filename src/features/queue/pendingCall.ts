// The call a caller started but hasn't logged yet. Kept in the phone's
// storage (localStorage). Y2 uses callStartedAt for the approx call time.
// Per caller (manual section 6, changed 2026-12-07): saved with the caller's
// userId, returned only to that caller, cleared on sign out.
const KEY = 'recovery-dialer:pending-call'

export type PendingCall = {
  userId: string // logged-in user who tapped Call
  accountNo: string
  customerName: string | null
  phoneDialed: string
  callStartedAt: string // ISO timestamp, when Call was tapped
  guarantorId?: number | null // Y3b: set when the call is to a guarantor, not the customer
  guarantorName?: string | null
}

export function savePendingCall(call: PendingCall) {
  try {
    localStorage.setItem(KEY, JSON.stringify(call))
  } catch {
    // storage blocked or full: the call still happens, it just isn't remembered
  }
}

/** The pending call, but only if it belongs to this user. Old entries without userId never match. */
export function getPendingCall(userId: string | null | undefined): PendingCall | null {
  if (!userId) return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<PendingCall>
    if (
      v.userId !== userId ||
      typeof v.accountNo !== 'string' ||
      typeof v.phoneDialed !== 'string' ||
      typeof v.callStartedAt !== 'string'
    ) {
      return null
    }
    return {
      userId: v.userId,
      accountNo: v.accountNo,
      customerName: v.customerName ?? null,
      phoneDialed: v.phoneDialed,
      callStartedAt: v.callStartedAt,
      guarantorId: typeof v.guarantorId === 'number' ? v.guarantorId : null,
      guarantorName: v.guarantorName ?? null,
    }
  } catch {
    return null
  }
}

export function clearPendingCall() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing to do
  }
}