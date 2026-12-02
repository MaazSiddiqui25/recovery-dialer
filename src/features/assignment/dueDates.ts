// M2d (Maaz): understanding OMS due dates.
// accounts.next_due_date (OMS NextDueDate) is the date of the OLDEST unpaid installment:
//   - customer up to date  -> this month's (or next month's) installment date
//   - customer behind      -> the first month they missed (e.g. 1 Oct while it's December)
// The DAY of that date is the customer's monthly due day (installments fall on the same day each month).

/** Today's date in Karachi as YYYY-MM-DD (the browser clock may be in another time zone). */
export function karachiToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())
}

/** Monthly due day (1–31) from a YYYY-MM-DD date, or null. */
export function dueDay(nextDueDate: string | null): number | null {
  if (!nextDueDate) return null
  const day = Number(nextDueDate.slice(8, 10))
  return day >= 1 && day <= 31 ? day : null
}

/** "1st", "2nd", "23rd" … */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

/**
 * Due today = the customer's due day is today (a due day of 29–31 counts on the last day of
 * a shorter month) AND they still owe for this month: either behind (arrears > 0) or their
 * oldest unpaid installment is today or earlier. Customers who already paid this month have
 * a next_due_date in a later month, so they don't count.
 */
export function isDueToday(nextDueDate: string | null, arrears: number, today = karachiToday()): boolean {
  const day = dueDay(nextDueDate)
  if (day === null || !nextDueDate) return false
  const [y, m, d] = today.split('-').map(Number)
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const effectiveDay = Math.min(day, lastDayOfMonth)
  if (effectiveDay !== d) return false
  return arrears > 0 || nextDueDate <= today
}

/** "1 Oct" from YYYY-MM-DD. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}