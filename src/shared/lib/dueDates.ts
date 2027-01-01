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
 * Due on a date = the customer's due day falls on that date (a due day of 29–31 counts on the
 * last day of a shorter month) AND they still owe for that month: either behind (arrears > 0)
 * or their oldest unpaid installment is on or before that date. Customers who already paid
 * that month have a next_due_date in a later month, so they don't count.
 * Matches the OMS installments sheet's unpaid rows for that day.
 * Known limit: a customer due on the 31st who is behind since a 30-day month (e.g. 30 Nov) shows
 * as due on the 30th, because OMS stored that month's date as the 30th (2 customers on 2026-12-01).
 */
export function isDueOn(nextDueDate: string | null, arrears: number, date: string): boolean {
  const day = dueDay(nextDueDate)
  if (day === null || !nextDueDate) return false
  const [y, m, d] = date.split('-').map(Number)
  const effectiveDay = Math.min(day, daysInMonth(y, m))
  if (effectiveDay !== d) return false
  return arrears > 0 || nextDueDate <= date
}

export function isDueToday(nextDueDate: string | null, arrears: number, today = karachiToday()): boolean {
  return isDueOn(nextDueDate, arrears, today)
}

/** Number of days in a month (month 1–12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** All dates of the month that contains `date`, as YYYY-MM-DD. */
export function datesOfMonth(date: string): string[] {
  const [y, m] = date.split('-').map(Number)
  const mm = String(m).padStart(2, '0')
  return Array.from({ length: daysInMonth(y, m) }, (_, i) => `${y}-${mm}-${String(i + 1).padStart(2, '0')}`)
}

/** "1 Oct" from YYYY-MM-DD. */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// ---- M2g (Maaz): month status, shared by the assign screen and the caller queue ----
// Manual section 6 "Due-date helpers" and section 11 (M2f, M2g).

/** The fields the month rules need. Fits an `accounts` row and a `caller_queue` row. */
export type DueAccount = {
  arrears: number | null
  next_due_date: string | null
  first_installment_due: string | null
}

/** Which queue tab an account belongs to this month. Every account gets exactly one. */
export type MonthStatus = 'due_today' | 'unpaid' | 'due_later' | 'paid'

/**
 * The account has an installment due in the month of `today` (its first installment is this
 * month or earlier). Older uploads did not store first_installment_due: treat those as due.
 */
export function hasInstallmentThisMonth(a: DueAccount, today = karachiToday()): boolean {
  if (!a.first_installment_due) return true
  return a.first_installment_due.slice(0, 7) <= today.slice(0, 7)
}

/**
 * Paid this month: has an installment this month, owes nothing (arrears 0), and the oldest unpaid
 * installment is in a later month, so this month's installment is paid. New sales whose first
 * installment is next month are NOT counted. Matches the OMS installments sheet's "Paid" rows.
 */
export function isPaidThisMonth(a: DueAccount, today = karachiToday()): boolean {
  if (!hasInstallmentThisMonth(a, today) || (a.arrears ?? 0) > 0 || !a.next_due_date) return false
  return a.next_due_date.slice(0, 7) > today.slice(0, 7)
}

/**
 * Month status, checked in this order:
 * 1. no installment this month (new sale)                       -> due_later
 * 2. paid this month                                            -> paid
 * 3. due today (isDueToday, includes behind customers due today) -> due_today
 * 4. this month's due day is already past                       -> unpaid
 * 5. otherwise (due day later this month)                        -> due_later
 * M2h: being behind (arrears > 0) no longer makes a customer unpaid by itself. A behind customer
 * whose due day is later this month is due_later, the same as OMS's installments list (OMS counts
 * this month's installment as unpaid only once its date has passed). Without a next_due_date the
 * date can't be checked, so then arrears > 0 -> unpaid, otherwise due_later.
 */
export function monthStatus(a: DueAccount, today = karachiToday()): MonthStatus {
  const arrears = a.arrears ?? 0
  if (!hasInstallmentThisMonth(a, today)) return 'due_later'
  if (isPaidThisMonth(a, today)) return 'paid'
  if (isDueToday(a.next_due_date, arrears, today)) return 'due_today'
  const day = dueDay(a.next_due_date)
  if (day === null) return arrears > 0 ? 'unpaid' : 'due_later'
  const [y, m, d] = today.split('-').map(Number)
  return Math.min(day, daysInMonth(y, m)) < d ? 'unpaid' : 'due_later'
}

// ---- M17 (Maaz): unpaid carried over from earlier months ----

/** The oldest unpaid installment is before this month, and something is still owed. */
export function isCarriedOver(
  a: { next_due_date: string | null; arrears: number | null; remaining_balance: number | null },
  today = karachiToday(),
): boolean {
  if (!a.next_due_date || a.next_due_date >= `${today.slice(0, 7)}-01`) return false
  return (a.arrears ?? 0) > 0 || (a.remaining_balance ?? 0) > 0
}

/** English month name; offset -1 = last month. */
export function monthName(offset = 0, today = karachiToday()): string {
  const [y, m] = today.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
}
