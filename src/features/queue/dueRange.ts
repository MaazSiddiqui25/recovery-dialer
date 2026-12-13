import { isDueOn, shortDate } from '../../shared/lib/dueDates'
import type { QueueRow } from './queueApi'

// Y1f: helpers for the caller queue's due-date filter (DueDateFilter.tsx, QueuePage.tsx).

/** One day: from === to. Dates are YYYY-MM-DD (Karachi). */
export type DueRange = { from: string; to: string }

const MAX_RANGE_DAYS = 92

const isIsoDate = (v: string | null | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** Reads ?from= / ?to= from the address. A missing or bad "to" means one day. */
export function readDueRange(from: string | null, to: string | null): DueRange | null {
  if (!isIsoDate(from)) return null
  if (!isIsoDate(to) || to === from) return { from, to: from }
  return from < to ? { from, to } : { from: to, to: from }
}

export function addDays(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Every date from..to (inclusive), at most MAX_RANGE_DAYS. */
export function datesBetween(range: DueRange): string[] {
  const out: string[] = []
  for (let d = range.from; d <= range.to && out.length < MAX_RANGE_DAYS; d = addDays(d, 1)) out.push(d)
  return out
}

/** Is this customer due on any date of the range? Returns the first such date, or null. */
export function dueDateInRange(row: QueueRow, dates: string[]): string | null {
  const arrears = Number(row.arrears ?? 0)
  return dates.find((d) => isDueOn(row.next_due_date, arrears, d)) ?? null
}

export function rangeLabel(range: DueRange) {
  return range.from === range.to ? `Due ${shortDate(range.from)}` : `Due ${shortDate(range.from)} – ${shortDate(range.to)}`
}