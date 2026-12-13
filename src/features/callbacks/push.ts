import { supabase } from '../../shared/lib/supabase'

// Y4a: callback reminders on the phone (manual 3.2 Y4).
// The phone asks for permission, the browser gives a push "subscription" (an address + keys),
// and we save it with save_push_subscription so Y4b's send-callback-push can reach this phone.
// Needs: the service worker (production builds only, public/sw.js) and VITE_VAPID_PUBLIC_KEY.

const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

/** True when this phone/browser can get reminders (Android Chrome; iPhone only as installed app). */
export function pushSupported(): boolean {
  return (
    !!PUBLIC_KEY &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function permission(): NotificationPermission | 'unsupported' {
  return pushSupported() ? Notification.permission : 'unsupported'
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null
  return (await navigator.serviceWorker.getRegistration()) ?? null
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4)
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON()
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: j.endpoint ?? '',
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
    p_user_agent: navigator.userAgent,
  })
  if (error) throw new Error(error.message)
}

/** Y4c: true when the phone's subscription was made with the current public key. */
function sameKey(sub: PushSubscription): boolean {
  const current = keyBytes(PUBLIC_KEY!)
  const raw = sub.options?.applicationServerKey
  if (!raw) return true // the browser doesn't say: keep it
  const old = new Uint8Array(raw)
  if (old.length !== current.length) return false
  for (let i = 0; i < old.length; i++) if (old[i] !== current[i]) return false
  return true
}

/**
 * Y4c: this phone's subscription, or null. A subscription made with an older key (after the
 * keys were changed) is dropped, so the caller signs up again without resetting Chrome by hand.
 */
async function currentSubscription(reg: ServiceWorkerRegistration): Promise<PushSubscription | null> {
  const sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub)) {
    await sub.unsubscribe()
    return null
  }
  return sub
}

async function subscribe(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY!) }
  try {
    return await reg.pushManager.subscribe(options)
  } catch {
    // e.g. an old subscription made with a different key: drop it and try once more
    const old = await reg.pushManager.getSubscription()
    if (old) await old.unsubscribe()
    return await reg.pushManager.subscribe(options)
  }
}

/** Button "Turn on reminders": ask permission, subscribe, save. */
export async function enableReminders(): Promise<'on' | 'denied' | 'unsupported'> {
  if (!pushSupported()) return 'unsupported'
  const reg = await registration()
  if (!reg) return 'unsupported'
  const result = await Notification.requestPermission()
  if (result !== 'granted') return 'denied'
  const sub = (await currentSubscription(reg)) ?? (await subscribe(reg))
  await save(sub)
  return 'on'
}

/** On every queue visit when permission is already given: make sure this phone is saved for this user. Silent. */
export async function refreshReminders(): Promise<boolean> {
  try {
    if (!pushSupported() || Notification.permission !== 'granted') return false
    const reg = await registration()
    if (!reg) return false
    const sub = (await currentSubscription(reg)) ?? (await subscribe(reg))
    await save(sub)
    return true
  } catch (e) {
    console.warn('Could not refresh reminders', e)
    return false
  }
}

/** On sign out: this phone stops getting this user's reminders. Never blocks sign out for long. */
export async function forgetReminders(): Promise<void> {
  const work = (async () => {
    const reg = await registration()
    const sub = reg ? await reg.pushManager.getSubscription() : null
    if (sub) await supabase.rpc('delete_push_subscription', { p_endpoint: sub.endpoint })
  })()
  await Promise.race([work.catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
}