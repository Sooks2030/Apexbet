/* APEX.BET service worker — lightweight app-shell cache.
   Core static files are cached for fast standalone launches, but
   ALL live traffic (Firebase Realtime Database, Auth, Google APIs)
   passes straight to the network untouched, so balances, chat,
   presence and leaderboards are never served stale. */
const CACHE_NAME = 'apexbet-v1';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* Live data hosts — always network, never intercepted or cached. */
  if (
    url.hostname.endsWith('firebaseio.com') ||
    url.hostname.endsWith('googleapis.com') ||
    url.hostname.endsWith('gstatic.com') ||
    url.hostname.endsWith('firebaseapp.com') ||
    url.protocol === 'wss:' ||
    url.protocol === 'ws:'
  ) {
    return;
  }

  /* Same-origin static assets: cache-first, then network + cache,
     falling back to the cached app shell when offline. */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          return res;
        }).catch(() => caches.match('./index.html'));
      })
    );
    return;
  }

  /* Cross-origin static (fonts etc.): stale-while-revalidate. */
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
