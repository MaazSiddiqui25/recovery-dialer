// M4b (Maaz): Excel export of the call log at /admin/reports.
// One row per call, oldest first, for a date range and one or all callers.
// Nothing is ever overwritten in `calls`, so "promised → no answer → no answer" stays three rows.

import { useEffect, useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { karachiToday } from '../../shared/lib/dueDates'
import { loadCallers, loadCalls } from './exportApi'
import type { ExportCall, ExportCaller } from './exportApi'

const KARACHI = 'Asia/Karachi'
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, day: '2-digit', month: 'short', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, hour: '2-digit', minute: '2-digit', hour12: true })
const date = (iso: string) => dateFmt.format(new Date(iso))
const time = (iso: string) => timeFmt.format(new Date(iso))

const CONTACT_LABEL: Record<string, string> = {
  customer: 'Customer',
  guarantor: 'Guarantor',
  whatsapp: 'WhatsApp',
}

// Plain words for every outcome in manual 5.1 (customer, guarantor and WhatsApp).
const OUTCOME_LABEL: Record<string, string> = {
  promised: 'Promised to pay',
  no_answer: 'No answer',
  blocked: 'Blocked',
  paid: 'Says paid',
  repo_claim: 'Repo claim',
  other: 'Other',
  will_pay: 'Guarantor: will pay',
  doesnt_know_customer: "Guarantor: doesn't know customer",
  wrong_number: 'Wrong number',
  refused: 'Refused',
  whatsapp_opened: 'WhatsApp opened',
}

/** Minutes from the Call tap to the saved result (estimate only; blank when Call wasn't tapped first). */
function estMinutes(c: ExportCall): number | '' {
  if (!c.call_started_at) return ''
  const ms = new Date(c.logged_at).getTime() - new Date(c.call_started_at).getTime()
  if (ms < 0) return ''
  return Math.round(ms / 6000) / 10 // one decimal
}

const firstOfMonth = (today: string) => `${today.slice(0, 7)}-01`

export function CallsExportPage() {
  const today = karachiToday()
  const [from, setFrom] = useState(firstOfMonth(today))
  const [to, setTo] = useState(today)
  const [callerId, setCallerId] = useState('') // '' = all callers
  const [callers, setCallers] = useState<ExportCaller[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    loadCallers()
      .then(setCallers)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  const badRange = !from || !to || from > to

  async function download() {
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const calls = await loadCalls(from, to, callerId || null)
      if (calls.length === 0) {
        setMessage('No calls were logged in this period, so there is nothing to download.')
        return
      }

      const header = [
        'Date',
        'Time',
        'Caller',
        'Account no',
        'Customer',
        'Branch',
        'Contact',
        'Number dialed',
        'Result',
        'Promised for',
        'Note',
        'Est. minutes',
      ]
      const body = calls.map((c) => [
        date(c.logged_at),
        time(c.logged_at),
        c.caller,
        c.account_no,
        c.customer_name,
        c.branch,
        CONTACT_LABEL[c.contact_type] ?? c.contact_type,
        c.phone_dialed ?? '',
        OUTCOME_LABEL[c.outcome] ?? c.outcome,
        c.promised_at ? `${date(c.promised_at)} ${time(c.promised_at)}` : '',
        c.note ?? '',
        estMinutes(c),
      ])

      // SheetJS is loaded only when someone downloads (same as the upload screen).
      const XLSX = await import('xlsx')
      const ws = XLSX.utils.aoa_to_sheet([header, ...body])
      ws['!cols'] = [12, 9, 12, 13, 24, 8, 10, 14, 22, 18, 40, 11].map((wch) => ({ wch }))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Calls')

      const who = callers.find((c) => c.id === callerId)?.username ?? 'all-callers'
      XLSX.writeFile(wb, `calls_${who}_${from}_to_${to}.xlsx`)
      setMessage(`Downloaded ${calls.length} call${calls.length === 1 ? '' : 's'}.`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Reports</h1>

      <Card className="space-y-4">
        <div>
          <p className="font-semibold text-slate-800">Call log (Excel)</p>
          <p className="text-sm text-slate-500">
            One row per call, oldest first. Every call stays in the log, so you can follow each customer's promises and
            missed calls. "Est. minutes" is the time from tapping Call to saving the result, so it's only an estimate.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="text-slate-600">From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">Caller</span>
            <select
              value={callerId}
              onChange={(e) => setCallerId(e.target.value)}
              className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3"
            >
              <option value="">All callers</option>
              {callers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name ? `${c.full_name} (${c.username})` : c.username}
                </option>
              ))}
            </select>
          </label>
        </div>

        {badRange && <p className="text-sm text-red-600">"From" must be on or before "To".</p>}

        <Button onClick={() => void download()} loading={busy} disabled={badRange}>
          Download Excel
        </Button>

        {busy && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Spinner /> Reading calls…
          </p>
        )}
        {message && <p className="text-sm text-slate-700">{message}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </Card>
    </div>
  )
}