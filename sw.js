/* Marvel Watchlist PWA service worker */
const VERSION = 'mwl-pwa-v19';
const SHELL_CACHE = VERSION + '-shell';
const RUNTIME_CACHE = VERSION + '-runtime';
const SHELL = ['./', './index.html', './posters.json', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './favicon-32.png', './favicon-16.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== SHELL_CACHE && k !== RUNTIME_CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Navigation: network-first so updates arrive, fall back to cached shell offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(async (res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        }
        const cached = await caches.match('./index.html');
        return cached || res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Same-origin app shell / data: stale-while-revalidate.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            return caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {}).then(() => res);
          }
          return res;
        }).catch(() => cached);
        e.waitUntil(network.catch(() => {}));
        return cached || network;
      })
    );
    return;
  }

  // Cross-origin poster images: cache-first runtime cache.
  if (req.destination === 'image') {
    e.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
            return res;
          });
        })
      )
    );
  }
});
