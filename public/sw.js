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
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Recovery Dialer', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag, // same tag replaces an older notification for the same customer
      data: { url: data.url || '/caller' },
    }),
  )
})

// Tapping the notification opens that customer's card (in the open app if there is one).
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