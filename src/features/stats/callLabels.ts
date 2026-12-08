// M4 (Maaz): plain words and date formats shared by the Excel (M4b) and PDF (M4c) call reports.

import type { ExportCall } from './exportApi'

const KARACHI = 'Asia/Karachi'
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, day: '2-digit', month: 'short', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, hour: '2-digit', minute: '2-digit', hour12: true })
export const fmtDate = (iso: string) => dateFmt.format(new Date(iso))
export const fmtTime = (iso: string) => timeFmt.format(new Date(iso))

export const CONTACT_LABEL: Record<string, string> = {
  customer: 'Customer',
  guarantor: 'Guarantor',
  whatsapp: 'WhatsApp',
}

// Plain words for every outcome in manual 5.1 (customer, guarantor and WhatsApp).
export const OUTCOME_LABEL: Record<string, string> = {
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

export const contactLabel = (c: ExportCall) => CONTACT_LABEL[c.contact_type] ?? c.contact_type
export const outcomeLabel = (c: ExportCall) => OUTCOME_LABEL[c.outcome] ?? c.outcome
export const promisedFor = (c: ExportCall) => (c.promised_at ? `${fmtDate(c.promised_at)} ${fmtTime(c.promised_at)}` : '')

/** Minutes from the Call tap to the saved result (estimate only; blank when Call wasn't tapped first). */
export function estMinutes(c: ExportCall): number | '' {
  if (!c.call_started_at) return ''
  const ms = new Date(c.logged_at).getTime() - new Date(c.call_started_at).getTime()
  if (ms < 0) return ''
  return Math.round(ms / 6000) / 10 // one decimal
}