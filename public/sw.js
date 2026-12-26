// Service worker: makes Android Chrome treat the site as an installable app, and (M16, Maaz,
// manual 5.16) stops the black / "not responding" screen on launch.
//
// Why the black screen happened: every page load went through fetch(); when the phone's network
// blipped while waking up (after unlocking, or coming back from a call) that fetch failed and the
// browser got a network error instead of the app. Now:
// - every request of our own site is tried 3 times (now, after 0.5 s, after 1.5 s);
// - page loads always go to the network first (so a new version arrives at once); the last good
//   page is kept, and shown only if all 3 tries fail. The app then starts and loads its data
//   from Supabase as usual (with the Retry boxes if the network is still down);
// - the app's own build files (/assets/..., their names change with every build) are kept after
//   the first load, so the saved page can start, and reopening is faster (M15's cache rule);
// - customer data (Supabase) is never cached here: it is not our own site, so it isn't touched.

const PAGE_CACHE = 'recovery-dialer-page-v1'
const ASSET_CACHE = 'recovery-dialer-assets-v1'
const PAGE_KEY = '/__last-good-page'
const RETRY_DELAYS_MS = [500, 1500]
// M16b: a page load that hangs (no answer at all) waits this long before the saved page is shown;
// the network answer still arrives in the background and refreshes the saved copy.
const SLOW_PAGE_MS = 4000
// With no saved page yet, give up after this long and show the "Can't reach the server" page.
const NO_COPY_GIVE_UP_MS = 20000

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGE_CACHE && k !== ASSET_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
)

self.addEventListener('fetch', (event) => {
  const req = event.request
  // Only our own pages and files; leave Supabase and other sites alone.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  const path = new URL(req.url).pathname
  if (req.mode === 'navigate') event.respondWith(page(event))
  else if (path.startsWith('/assets/')) event.respondWith(asset(req))
  else event.respondWith(fetchWithRetry(req).catch(() => Response.error()))
})

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** fetch, tried again twice if the network fails (a server answer, even an error, is not retried). */
async function fetchWithRetry(req) {
  try {
    return await fetch(req)
  } catch (err) {
    let last = err
    for (const ms of RETRY_DELAYS_MS) {
      await wait(ms)
      try {
        return await fetch(req)
      } catch (e) {
        last = e
      }
    }
    throw last
  }
}

/**
 * Page load: network first (3 tries). If the network fails, or doesn't answer within 4 s (M16b: the
 * phone's connection hangs after waking up), the last good page is shown at once and the network
 * answer, when it comes, only refreshes the saved copy. With no saved copy: wait up to 20 s, then
 * a small "Can't reach the server · Retry" page.
 */
async function page(event) {
  const req = event.request
  const network = fetchWithRetry(req).then((res) => {
    const type = res.headers.get('content-type') || ''
    if (res.ok && type.includes('text/html')) event.waitUntil(savePage(res.clone()).catch(() => {}))
    return res
  })
  network.catch(() => {}) // never an unhandled rejection

  let saved = null
  try {
    saved = await (await caches.open(PAGE_CACHE)).match(PAGE_KEY)
  } catch {
    // cache not available
  }

  if (!saved) {
    return Promise.race([
      network,
      wait(NO_COPY_GIVE_UP_MS).then(() => {
        throw new Error('slow')
      }),
    ]).catch(() => offlinePage())
  }

  const first = await Promise.race([
    network.then(
      (res) => ({ res }),
      () => ({ res: null }),
    ),
    wait(SLOW_PAGE_MS).then(() => ({ res: null })),
  ])
  if (first.res) return first.res
  event.waitUntil(network.catch(() => {})) // keep refreshing the saved copy in the background
  return saved
}

/** Keep this page, and drop saved build files it doesn't use (old builds). */
async function savePage(res) {
  const html = await res.text()
  const pages = await caches.open(PAGE_CACHE)
  await pages.put(PAGE_KEY, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }))
  const used = new Set((html.match(/\/assets\/[^"'\s)]+/g) || []).map((p) => new URL(p, self.location.origin).href))
  if (used.size === 0) return
  const assets = await caches.open(ASSET_CACHE)
  const keys = await assets.keys()
  // Keep files the page uses, and files loaded later by it (lazy pages, fonts): only drop
  // files that were saved more than 2 days before and aren't in this page.
  await Promise.all(
    keys.map(async (k) => {
      if (used.has(k.url)) return
      const r = await assets.match(k)
      const savedAt = Number(r && r.headers.get('x-saved-at')) || 0
      if (Date.now() - savedAt > 2 * 24 * 60 * 60 * 1000) await assets.delete(k)
    }),
  )
}

/** Build files: from the saved copy if we have it (names change with every build), else the network. */
async function asset(req) {
  const assets = await caches.open(ASSET_CACHE).catch(() => null)
  const hit = assets && (await assets.match(req))
  if (hit) return hit
  try {
    const res = await fetchWithRetry(req)
    if (res.ok && assets) {
      const body = await res.clone().blob()
      const headers = new Headers(res.headers)
      headers.set('x-saved-at', String(Date.now()))
      assets.put(req, new Response(body, { status: res.status, headers })).catch(() => {})
    }
    return res
  } catch {
    return Response.error()
  }
}

function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Recovery Dialer</title></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0">
<div style="text-align:center;padding:24px;max-width:320px">
<p style="font-size:18px;font-weight:600;margin:0 0 8px">Can't reach the server</p>
<p style="color:#475569;margin:0 0 20px">Check the internet and tap Retry.</p>
<button onclick="location.reload()" style="background:#047857;color:#fff;border:0;border-radius:12px;padding:12px 28px;font-size:16px;font-weight:600">Retry</button>
</div></body></html>`
  return new Response(html, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } })
}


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