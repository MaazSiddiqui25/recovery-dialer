// Plain words and date formats for calls, shared by the Reports page (M4b Excel, M4c PDF) and the
// admin customer page (M5). Moved here from src/features/stats/callLabels.ts in M5 (manual 5.11, 6 "Call labels"),
// so every admin screen says the same thing.

const KARACHI = 'Asia/Karachi'
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, day: '2-digit', month: 'short', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: KARACHI, hour: '2-digit', minute: '2-digit', hour12: true })
export const fmtDate = (iso: string) => dateFmt.format(new Date(iso))
export const fmtTime = (iso: string) => timeFmt.format(new Date(iso))
export const fmtDateTime = (iso: string) => `${fmtDate(iso)} ${fmtTime(iso)}`

/** The fields of a `calls` row the labels need. Fits a report row and a customer page row. */
export type LabelCall = {
  contact_type: string
  outcome: string
  promised_at: string | null
  callback_at?: string | null
  call_started_at: string | null
  logged_at: string
}

export const CONTACT_LABEL: Record<string, string> = {
  customer: 'Customer',
  guarantor: 'Guarantor',
  whatsapp: 'WhatsApp',
}

// Plain words for every outcome in manual 5.1 (customer, guarantor and WhatsApp).
// no_answer is used for both customer and guarantor calls; the contact column says which.
export const OUTCOME_LABEL: Record<string, string> = {
  promised: 'Promised to pay',
  no_answer: 'No answer',
  blocked: 'Blocked',
  paid: 'Says paid',
  repo_claim: 'Repo claim',
  other: 'Other',
  will_pay: 'Will pay / will tell customer',
  doesnt_know_customer: "Doesn't know customer",
  wrong_number: 'Wrong number',
  refused: 'Refused',
  whatsapp_opened: 'WhatsApp sent',
}

export const contactLabel = (c: Pick<LabelCall, 'contact_type'>) => CONTACT_LABEL[c.contact_type] ?? c.contact_type
export const outcomeLabel = (c: Pick<LabelCall, 'outcome'>) => OUTCOME_LABEL[c.outcome] ?? c.outcome
export const promisedFor = (c: Pick<LabelCall, 'promised_at'>) => (c.promised_at ? fmtDateTime(c.promised_at) : '')
/** "Remind me to call back" time (Y2c), blank when none. */
export const callBackAt = (c: Pick<LabelCall, 'callback_at'>) => (c.callback_at ? fmtDateTime(c.callback_at) : '')

/** Minutes from the Call tap to the saved result (estimate only; blank when Call wasn't tapped first). */
export function estMinutes(c: Pick<LabelCall, 'call_started_at' | 'logged_at'>): number | '' {
  if (!c.call_started_at) return ''
  const ms = new Date(c.logged_at).getTime() - new Date(c.call_started_at).getTime()
  if (ms < 0) return ''
  return Math.round(ms / 6000) / 10 // one decimal
}
