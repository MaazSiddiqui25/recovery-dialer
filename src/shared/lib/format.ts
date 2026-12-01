const KARACHI = 'Asia/Karachi'

// Today's date in Karachi as YYYY-MM-DD (same format as next_due_date).
export function todayKarachi(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: KARACHI }).format(new Date())
}

export function formatPKR(value: number | string | null | undefined): string {
  const n = Number(value ?? 0)
  return 'Rs ' + n.toLocaleString('en-PK', { maximumFractionDigits: 0 })
}

// "5 Dec" for a date like 2026-12-05
export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value.length === 10 ? `${value}T00:00:00+05:00` : value)
  return new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, day: 'numeric', month: 'short' }).format(d)
}

// "5 Dec, 3:30 pm" for a timestamp
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: KARACHI, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(value))
}