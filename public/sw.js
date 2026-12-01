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