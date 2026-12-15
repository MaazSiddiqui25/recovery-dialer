// M8 (Maaz): weekly backup download (manual 5.14). One Excel file, one sheet per table, plus an
// "About" sheet with the date, row counts and any table that couldn't be read. Reads only.
// The free Supabase plan has no backup Maaz can download; call history, notes, promises, guarantors,
// added numbers and repo history exist only in this database. Treat the file like an OMS export.

import { supabase } from '../../shared/lib/supabase'

type Row = Record<string, unknown>

// Minimal view of the client, so any table name can be read with the same code.
type Page = { data: Row[] | null; error: { message: string } | null }
type Builder = {
  select: (cols: string) => Builder
  order: (col: string, opts?: { ascending?: boolean }) => Builder
  range: (from: number, to: number) => PromiseLike<Page>
}
const db = supabase as unknown as { from: (table: string) => Builder }

/** Table, columns, and the columns that give a stable order for paging. */
const TABLES: { name: string; cols?: string; order: string[] }[] = [
  { name: 'calls', order: ['id'] },
  { name: 'call_corrections', order: ['id'] },
  { name: 'call_checks', order: ['id'] },
  { name: 'repo_status', order: ['account_no'] },
  { name: 'repo_events', order: ['id'] },
  { name: 'account_phones', order: ['id'] },
  { name: 'account_phones_history', order: ['id'] },
  { name: 'guarantors', order: ['id'] },
  { name: 'guarantors_history', order: ['id'] },
  { name: 'assignments', order: ['account_no'] },
  { name: 'profiles', cols: 'id, username, full_name, role, active, created_at', order: ['username'] },
  { name: 'uploads', order: ['id'] },
  { name: 'account_snapshots', order: ['snapshot_date', 'account_no'] },
  { name: 'message_templates', order: ['key'] },
  { name: 'accounts', order: ['account_no'] },
]

const PAGE = 1000
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const karachi = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Karachi',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
/** "2026-12-14 18:52:03" in Karachi time. */
function karachiTime(iso: string): string {
  const p = Object.fromEntries(karachi.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}`
}

async function readTable(t: (typeof TABLES)[number], onProgress: (n: number) => void): Promise<Row[]> {
  const rows: Row[] = []
  for (let start = 0; ; start += PAGE) {
    let q = db.from(t.name).select(t.cols ?? '*')
    for (const c of t.order) q = q.order(c)
    const { data, error } = await q.range(start, start + PAGE - 1)
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    onProgress(rows.length)
    if (!data || data.length < PAGE) break
  }
  return rows
}

/**
 * Times become two columns: the column itself in Karachi time, and "<column>_iso" with the stored
 * value, so nothing is lost. Objects (jsonb) are written as JSON text.
 */
function toSheetRows(rows: Row[]): Row[] {
  const timeCols = new Set<string>()
  for (const r of rows) for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && ISO_TIME.test(v)) timeCols.add(k)
  return rows.map((r) => {
    const out: Row = {}
    for (const [k, v] of Object.entries(r)) {
      if (timeCols.has(k)) {
        out[k] = typeof v === 'string' ? karachiTime(v) : null
        out[`${k}_iso`] = v ?? null
      } else if (v !== null && typeof v === 'object') out[k] = JSON.stringify(v)
      else out[k] = v
    }
    return out
  })
}

/** Reads every table and downloads recovery-backup-<date>.xlsx. Returns the total rows saved. */
export async function downloadBackup(today: string, onProgress: (text: string) => void): Promise<{ rows: number; failed: string[] }> {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const about: Row[] = []
  const failed: string[] = []
  const sheets: { name: string; rows: Row[] }[] = []
  let total = 0

  for (const t of TABLES) {
    try {
      const rows = await readTable(t, (n) => onProgress(`Reading ${t.name}… ${n.toLocaleString('en-PK')} rows`))
      sheets.push({ name: t.name, rows: toSheetRows(rows) })
      about.push({ table: t.name, rows: rows.length, status: 'ok' })
      total += rows.length
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      failed.push(t.name)
      about.push({ table: t.name, rows: 0, status: `could not read: ${msg}` })
    }
  }

  const head: Row[] = [
    { table: 'Recovery Dialer backup', rows: null, status: `made ${karachiTime(new Date().toISOString())} (Karachi)` },
    { table: 'Contains customer data', rows: null, status: 'keep it like an OMS export: never on WhatsApp, never in GitHub' },
    { table: '', rows: null, status: '' },
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([...head, ...about]), 'About')
  for (const s of sheets) {
    const ws = s.rows.length ? XLSX.utils.json_to_sheet(s.rows) : XLSX.utils.aoa_to_sheet([['(no rows)']])
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31))
  }
  onProgress('Writing the file…')
  XLSX.writeFile(wb, `recovery-backup-${today}.xlsx`)
  return { rows: total, failed }
}
