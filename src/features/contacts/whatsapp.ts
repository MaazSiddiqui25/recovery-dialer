import { supabase } from '../../shared/lib/supabase'
import { modelName } from '../../shared/lib/productName'
import { daysInMonth, dueDay, karachiToday, shortDate } from '../../shared/lib/dueDates'
import { formatPKR } from '../../shared/lib/format'
import type { Database } from '../../types/database'

// Y3c: WhatsApp reminder (manual 3.2, 6 "Template text").
// The text comes from message_templates (key 'whatsapp_reminder', edited on /admin/templates),
// with {name}, {amount} and {due_date} filled in from the account.
// Opening WhatsApp is logged as a calls row (contact_type 'whatsapp', outcome 'whatsapp_opened').
// It is NOT a call: stats and "calls today" leave it out, and the queue's "last call" ignores it.

type CallInsert = Database['public']['Tables']['calls']['Insert']

export const WHATSAPP_REMINDER = 'whatsapp_reminder'
/** M9 (Maaz): message to a guarantor about the customer's installment. {guarantor} = guarantor's name. */
export const WHATSAPP_GUARANTOR = 'whatsapp_guarantor'

/** Used only if the template can't be loaded (e.g. no network for a moment). */
export const FALLBACK_REMINDER =
  'Assalam o Alaikum {name}, Qist Bazaar ki taraf se yaad-dehani: aap ke mobile ({model}) ki qist {amount} ki tareekh {due_date} hai. ' +
  'Barah-e-karam waqt par adaigi kar dein. Agar aap adaigi kar chuke hain to is message ko nazar-andaz kar dein. Shukriya.'

/** Used until the admin saves a guarantor text on /admin/templates, or if it can't be loaded. */
export const FALLBACK_GUARANTOR =
  'Assalam o Alaikum {guarantor}, Qist Bazaar ki taraf se: aap {name} ke zaamin (guarantor) hain. ' +
  'Un ke mobile ({model}) ki qist {amount} ki tareekh {due_date} hai. Barah-e-karam unhein waqt par adaigi ki yaad dila dein. ' +
  'Agar adaigi ho chuki hai to is message ko nazar-andaz kar dein. Shukriya.'

export type Template = Database['public']['Tables']['message_templates']['Row']

export async function fetchTemplate(key: string): Promise<Template | null> {
  const { data, error } = await supabase.from('message_templates').select('*').eq('key', key).maybeSingle()
  if (error) throw new Error(error.message)
  return data as Template | null
}

/** Admin only (row-level security). Who and when are set by the database. */
export async function saveTemplate(key: string, body: string): Promise<void> {
  const { error } = await supabase.from('message_templates').upsert({ key, body })
  if (error) throw new Error(error.message)
}

export type ReminderValues = { name: string; amount: string; due_date: string; guarantor?: string; model?: string }

export function fillTemplate(body: string, v: ReminderValues): string {
  return body
    .replaceAll('{name}', v.name)
    .replaceAll('{amount}', v.amount)
    .replaceAll('{due_date}', v.due_date)
    .replaceAll('{guarantor}', v.guarantor ?? '')
    .replaceAll('{model}', v.model || 'mobile')
}

/**
 * Values for one customer. Amount: what they are behind if behind, otherwise the monthly installment.
 * Due date: this month's date for their due day (e.g. "15 Dec"); if this month is already paid,
 * their next due date (e.g. "15 Jan").
 */
export function reminderValues(
  a: {
    customer_name: string | null
    arrears: number | null
    installment_amount: number | null
    next_due_date: string | null
    product_name?: string | null // M11/M12: phone model, for {model}
  },
  today = karachiToday(),
): ReminderValues {
  const behind = Number(a.arrears ?? 0) > 0
  let due = '—'
  const day = dueDay(a.next_due_date)
  if (a.next_due_date && day) {
    const [y, m] = today.split('-').map(Number)
    const endOfMonth = `${today.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`
    if (a.next_due_date > endOfMonth) due = shortDate(a.next_due_date)
    else due = shortDate(`${today.slice(0, 7)}-${String(Math.min(day, daysInMonth(y, m))).padStart(2, '0')}`)
  }
  return {
    name: a.customer_name?.trim() || 'Customer',
    amount: formatPKR(behind ? a.arrears : a.installment_amount),
    due_date: due,
    model: modelName(a.product_name),
  }
}


/** wa.me link for an 11-digit Pakistani number (03001234567 -> 923001234567). */
export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/92${phone.replace(/^0/, '')}?text=${encodeURIComponent(text)}`
}

/** note: M9 writes "Guarantor: <name>" for a WhatsApp to a guarantor, so the history shows who got it. */
export async function logWhatsAppOpened(accountNo: string, callerId: string, phone: string, note?: string): Promise<void> {
  const row: CallInsert = {
    account_no: accountNo,
    caller_id: callerId,
    contact_type: 'whatsapp',
    outcome: 'whatsapp_opened',
    phone_dialed: phone,
    note: note ?? null,
  }
  const { error } = await supabase.from('calls').insert(row)
  if (error) throw new Error(error.message)
}