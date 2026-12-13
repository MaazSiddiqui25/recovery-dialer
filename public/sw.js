// Minimal service worker so Android Chrome treats the site as an installable app.
// It does NOT cache anything: every request still goes to the network,
// so callers always see fresh data (offline mode is out of scope).

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const req = event.request
  // Only our own pages and files; leave Supabase and other sites alone.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  event.respondWith(fetch(req))
})


// ---- Y4a: callback reminders (push notifications) ----
// Y4b's Edge Function send-callback-push sends { title, body, url, tag } as JSON.
// Y4c: stronger notification (vibration, stays until tapped, re-alerts for the same customer)
// and a message to the open app, which then shows its own pop-up (InAppReminder).
// Whether Android also drops it down from the top of the screen is the phone's per-site
// setting ("Pop on screen" / "Floating notifications"); a website can't force that.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Recovery Dialer'
  const body = data.body || ''
  const url = data.url || '/caller'
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: data.tag, // same tag replaces an older notification for the same customer
        renotify: true, // ...and still rings / vibrates again when it does
        requireInteraction: true, // stays until the caller taps or swipes it
        vibrate: [400, 200, 400, 200, 400],
        silent: false,
        actions: [{ action: 'open', title: 'Open customer' }],
        data: { url },
      }),
      // Y4c: tell any open window of the app, so it can show the in-app pop-up
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((list) => list.forEach((c) => c.postMessage({ type: 'recovery-dialer:reminder', title, body, url }))),
    ]),
  )
})

// Tapping the notification (or its "Open customer" button) opens that customer's card,
// in the open app if there is one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL((event.notification.data && event.notification.data.url) || '/caller', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then((c) => (c && 'navigate' in c ? c.navigate(url) : c))
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})