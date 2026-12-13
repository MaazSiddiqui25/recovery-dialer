// Y4b (Yousuf): Edge Function `send-callback-push` (manual 3.2 Y4, 3.4).
// Runs every 5 minutes (pg_cron, set up once per project; see the Y4b PR). Finds promises whose
// time has come (callback_reminders_due(), same rule as the Callbacks tab), sends ONE notification
// per promise to every phone of the caller who now holds the account, and records it in
// callback_pushes so it is never sent twice. Phones that no longer accept pushes are removed.
//
// Secrets (set with `npx supabase secrets set ...`, never in code, chat or GitHub):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  from `npx web-push generate-vapid-keys` (same public key as the app's VITE_VAPID_PUBLIC_KEY)
//   VAPID_SUBJECT                        e.g. mailto:someone@example.com (who to contact about these pushes)
//   CRON_SECRET                          a long random string; the scheduled job sends it in the x-cron-secret header
// Deploy (CLI linked to the right project):
//   npx supabase functions deploy send-callback-push --no-verify-jwt
// "--no-verify-jwt": nobody logs in here; the function checks CRON_SECRET itself.

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

type Due = {
  call_id: number
  account_no: string
  customer_name: string | null
  promised_at: string // the reminder time (promise or call-back)
  user_id: string
  kind?: 'promise' | 'call_back' // Y2c
}
type Sub = { id: number; endpoint: string; p256dh: string; auth: string }

function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

/** Reads a key from the new JSON key lists, falling back to the legacy variable (same as create-caller). */
function readKey(listVar: string, legacyVar: string): string | undefined {
  try {
    const list = JSON.parse(Deno.env.get(listVar) ?? '{}') as Record<string, string>
    const key = list['default'] ?? Object.values(list)[0]
    if (key) return key
  } catch {
    // ignore and fall back
  }
  return Deno.env.get(legacyVar) ?? undefined
}

/** Constant-time comparison, so the secret can't be guessed from response times. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Karachi', hour: 'numeric', minute: '2-digit', hour12: true })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' })

  const cronSecret = Deno.env.get('CRON_SECRET')
  const given = req.headers.get('x-cron-secret') ?? ''
  if (!cronSecret || !sameSecret(given, cronSecret)) return reply(401, { error: 'Not allowed.' })

  const url = Deno.env.get('SUPABASE_URL')
  const secretKey = readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY')
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')
  if (!url || !secretKey || !vapidPublic || !vapidPrivate || !vapidSubject) {
    return reply(500, { error: 'Server is missing its settings (Supabase or VAPID).' })
  }
  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate)

  const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } })

  const { data: due, error: dueError } = await db.rpc('callback_reminders_due')
  if (dueError) return reply(500, { error: dueError.message })

  const summary = { due: (due ?? []).length, sent: 0, no_device: 0, failed: 0, removed_devices: 0 }

  for (const d of (due ?? []) as Due[]) {
    // Claim it first: if two runs overlap, only the one that inserts the row sends.
    const { data: claimed, error: claimError } = await db
      .from('callback_pushes')
      .upsert({ call_id: d.call_id, account_no: d.account_no, user_id: d.user_id }, { onConflict: 'call_id', ignoreDuplicates: true })
      .select('call_id')
    if (claimError || !claimed || claimed.length === 0) continue

    const { data: subs } = await db
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', d.user_id)

       const who = d.customer_name?.trim() || d.account_no
    const at = timeFmt.format(new Date(d.promised_at))
    const payload = JSON.stringify({
      title: d.kind === 'call_back' ? 'Call back now' : 'Callback due',
      body:
        d.kind === 'call_back'
          ? `Call back ${who} (you set a reminder for ${at}). Tap to open.`
          : `${who} promised to pay at ${at}. Tap to open.`,
      url: `/caller/account/${encodeURIComponent(d.account_no)}`,
      tag: `callback-${d.account_no}`,
    })

    let delivered = 0
    let failed = 0
    for (const s of (subs ?? []) as Sub[]) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
          TTL: 60 * 60, // drop it if the phone is offline for more than an hour
          urgency: 'high',
        })
        delivered++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          // the phone unsubscribed or the app was removed: forget it
          await db.from('push_subscriptions').delete().eq('id', s.id)
          summary.removed_devices++
        } else {
          failed++
          console.warn('push failed', status, (e as Error).message)
        }
      }
    }

    const result = delivered > 0 ? 'sent' : failed > 0 ? 'failed' : 'no_device'
    summary[result]++
    await db.from('callback_pushes').update({ devices: delivered, result }).eq('call_id', d.call_id)
  }

  return reply(200, summary)
})