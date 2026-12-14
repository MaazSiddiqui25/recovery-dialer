// M4c (Maaz): call history grouped by customer, each customer's calls in date order (manual 3.1 M4, section 11).
// Shown on the Reports page; "Print / Save as PDF" uses the phone's or PC's own print dialog,
// so no PDF package is needed. While printing, only this report is shown (the rest of the page is hidden).

import { Button } from '../../shared/components'
import type { ExportCall } from './exportApi'
import { callBackAt, contactLabel, estMinutes, fmtDate, fmtTime, outcomeLabel, promisedFor } from '../../shared/lib/callLabels'

export type CustomerGroup = {
  account_no: string
  customer_name: string
  branch: string
  calls: ExportCall[]
}

/** Groups calls by account, customers A–Z by name; calls stay in date order (oldest first). */
export function groupByCustomer(calls: ExportCall[]): CustomerGroup[] {
  const map = new Map<string, CustomerGroup>()
  for (const c of calls) {
    let g = map.get(c.account_no)
    if (!g) {
      g = { account_no: c.account_no, customer_name: c.customer_name, branch: c.branch, calls: [] }
      map.set(c.account_no, g)
    }
    g.calls.push(c)
  }
  return [...map.values()].sort(
    (a, b) => a.customer_name.localeCompare(b.customer_name) || a.account_no.localeCompare(b.account_no),
  )
}

// While printing, hide everything except the report and let it start at the top of the page.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #calls-pdf-report, #calls-pdf-report * { visibility: visible !important; }
  #calls-pdf-report { position: absolute; left: 0; top: 0; width: 100%; padding: 0; box-shadow: none; }
  #calls-pdf-report .no-print { display: none !important; }
  #calls-pdf-report section { break-inside: avoid; }
  @page { margin: 12mm; }
}
`

type Props = {
  groups: CustomerGroup[]
  title: string // e.g. "All callers · 01 Dec 2026 to 09 Dec 2026"
  madeAt: string // ISO time the report was made
}

export function CallsPdfReport({ groups, title, madeAt }: Props) {
  const total = groups.reduce((n, g) => n + g.calls.length, 0)

  return (
    <div id="calls-pdf-report" className="space-y-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <style>{PRINT_CSS}</style>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold text-slate-900">Call history by customer</p>
          <p className="text-sm text-slate-600">{title}</p>
          <p className="text-xs text-slate-500">
            {groups.length} customer{groups.length === 1 ? '' : 's'} · {total} call{total === 1 ? '' : 's'} · made{' '}
            {fmtDate(madeAt)} {fmtTime(madeAt)}
          </p>
        </div>
        <Button className="no-print" onClick={() => window.print()}>
          Print / Save as PDF
        </Button>
      </div>

      {groups.map((g) => (
        <section key={g.account_no} className="border-t border-slate-200 pt-3">
          <p className="font-semibold text-slate-900">
            {g.customer_name || 'Unknown customer'}{' '}
            <span className="font-normal text-slate-500">
              · {g.account_no}
              {g.branch ? ` · ${g.branch}` : ''} · {g.calls.length} call{g.calls.length === 1 ? '' : 's'}
            </span>
          </p>
          <div className="overflow-x-auto">
            <table className="mt-2 w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Date</th>
                  <th className="py-1 pr-3 font-medium">Caller</th>
                  <th className="py-1 pr-3 font-medium">Contact</th>
                  <th className="py-1 pr-3 font-medium">Result</th>
                  <th className="py-1 pr-3 font-medium">Promised for</th>
                  <th className="py-1 pr-3 font-medium">Call back at</th>
                  <th className="py-1 pr-3 font-medium">Note</th>
                  <th className="py-1 font-medium">Min</th>
                </tr>
              </thead>
              <tbody>
                {g.calls.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap py-1 pr-3">
                      {fmtDate(c.logged_at)} {fmtTime(c.logged_at)}
                    </td>
                    <td className="py-1 pr-3">{c.caller}</td>
                    <td className="py-1 pr-3">{contactLabel(c)}</td>
                    <td className="py-1 pr-3">
                      {outcomeLabel(c)}
                      {c.original_outcome && (
                        <span className="text-xs text-amber-800"> (corrected, was {outcomeLabel({ outcome: c.original_outcome })})</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-1 pr-3">{promisedFor(c)}</td>
                    <td className="whitespace-nowrap py-1 pr-3">{callBackAt(c)}</td>
                    <td className="py-1 pr-3">{c.note ?? ''}</td>
                    <td className="py-1">{estMinutes(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}