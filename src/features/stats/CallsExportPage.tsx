// M4b + M4c (Maaz): Reports page at /admin/reports.
// M4b: Excel call log, one row per call, oldest first.
// M4c: call history grouped by customer, printable / saved as PDF from the browser.
// Nothing is ever overwritten in `calls`, so "promised → no answer → no answer" stays three rows.

import { useEffect, useState } from 'react'
import { Button, Card, Spinner } from '../../shared/components'
import { karachiToday } from '../../shared/lib/dueDates'
import { loadCallers, loadCalls } from './exportApi'
import type { ExportCaller } from './exportApi'
import { callBackAt, contactLabel, estMinutes, fmtDate, fmtTime, outcomeLabel, promisedFor } from '../../shared/lib/callLabels'
import { CustomerSearch } from '../customers/CustomerSearch'
import { BackupCard } from './BackupCard'
import { CallsPdfReport, groupByCustomer } from './CallsPdfReport'
import type { CustomerGroup } from './CallsPdfReport'

const firstOfMonth = (today: string) => `${today.slice(0, 7)}-01`
const shortDay = (d: string) => fmtDate(`${d}T12:00:00+05:00`)

type Report = { groups: CustomerGroup[]; title: string; madeAt: string }

export function CallsExportPage() {
  const today = karachiToday()
  const [from, setFrom] = useState(firstOfMonth(today))
  const [to, setTo] = useState(today)
  const [callerId, setCallerId] = useState('') // '' = all callers
  const [callers, setCallers] = useState<ExportCaller[]>([])
  const [busy, setBusy] = useState<'excel' | 'pdf' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [report, setReport] = useState<Report | null>(null)

  useEffect(() => {
    loadCallers()
      .then(setCallers)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  const badRange = !from || !to || from > to
  const caller = callers.find((c) => c.id === callerId)

  async function fetchCalls(kind: 'excel' | 'pdf') {
    setBusy(kind)
    setError(null)
    setMessage(null)
    try {
      const calls = await loadCalls(from, to, callerId || null)
      if (calls.length === 0) setMessage('No calls were logged in this period.')
      return calls
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
      return []
    } finally {
      setBusy(null)
    }
  }

  async function downloadExcel() {
    const calls = await fetchCalls('excel')
    if (calls.length === 0) return
    try {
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
        'Corrected (was)',
        'Promised for',
        'Call back at',
        'Note',
        'Est. minutes',
      ]
      const body = calls.map((c) => [
        fmtDate(c.logged_at),
        fmtTime(c.logged_at),
        c.caller,
        c.account_no,
        c.customer_name,
        c.branch,
        contactLabel(c),
        c.phone_dialed ?? '',
        outcomeLabel(c),
        c.original_outcome ? outcomeLabel({ outcome: c.original_outcome }) : '',
        promisedFor(c),
        callBackAt(c),
        c.note ?? '',
        estMinutes(c),
      ])

      // SheetJS is loaded only when someone downloads (same as the upload screen).
      const XLSX = await import('xlsx')
      const ws = XLSX.utils.aoa_to_sheet([header, ...body])
      ws['!cols'] = [12, 9, 12, 13, 24, 8, 10, 14, 26, 22, 18, 18, 40, 11].map((wch) => ({ wch }))
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Calls')
      XLSX.writeFile(wb, `calls_${caller?.username ?? 'all-callers'}_${from}_to_${to}.xlsx`)
      setMessage(`Downloaded ${calls.length} call${calls.length === 1 ? '' : 's'}.`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function showReport() {
    setReport(null)
    const calls = await fetchCalls('pdf')
    if (calls.length === 0) return
    setReport({
      groups: groupByCustomer(calls),
      title: `${caller ? (caller.full_name ?? caller.username) : 'All callers'} · ${shortDay(from)} to ${shortDay(to)}`,
      madeAt: new Date().toISOString(),
    })
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Reports</h1>

      <CustomerSearch />

      <Card className="space-y-4">
        <div>
          <p className="font-semibold text-slate-800">Call log</p>
          <p className="text-sm text-slate-500">
            Every call stays in the log, so you can follow each customer's promises and missed calls. "Est. minutes" is
            the time from tapping Call to saving the result, so it's only an estimate.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm">
            <span className="text-slate-600">From</span>
            <input
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value)
                setReport(null)
              }}
              className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">To</span>
            <input
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value)
                setReport(null)
              }}
              className="mt-1 block min-h-12 w-full rounded-xl border border-slate-300 px-3"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-600">Caller</span>
            <select
              value={callerId}
              onChange={(e) => {
                setCallerId(e.target.value)
                setReport(null)
              }}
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

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void downloadExcel()} loading={busy === 'excel'} disabled={badRange || busy !== null}>
            Download Excel (one row per call)
          </Button>
          <Button
            variant="secondary"
            onClick={() => void showReport()}
            loading={busy === 'pdf'}
            disabled={badRange || busy !== null}
          >
            By customer (PDF)
          </Button>
        </div>

        {busy && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Spinner /> Reading calls…
          </p>
        )}
        {message && <p className="text-sm text-slate-700">{message}</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </Card>

      <BackupCard />

      {report && <CallsPdfReport groups={report.groups} title={report.title} madeAt={report.madeAt} />}
    </div>
  )
}