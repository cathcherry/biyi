// 笔忆 service worker: offline use after the first visit.
// - pages: network first, cached copy when offline
// - built assets, data and stroke files: cache first (they are versioned by the build or immutable)
// Restricted dictionaries and personal data live in IndexedDB, never in this cache.
const VERSION = 'biyi-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k.startsWith('biyi-')).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!sameOrigin && !isFont) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))),
    );
    return;
  }
  // data JSON may change between deployments: stale-while-revalidate; everything else cache-first
  const swr = sameOrigin && /\/data\/[^/]+\.json$/.test(url.pathname);
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
      if (hit) { if (swr) net.catch(() => {}); return hit; }
      return net;
    }),
  );
});

// the app can ask to pre-download files for offline study
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'precache' || !Array.isArray(e.data.urls)) return;
  const port = e.ports[0];
  caches.open(VERSION).then(async (c) => {
    let done = 0, failed = 0;
    const urls = e.data.urls;
    for (let i = 0; i < urls.length; i += 24) {
      await Promise.all(urls.slice(i, i + 24).map(async (u) => {
        try { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r); else failed++; } done++; } catch { failed++; }
      }));
      port?.postMessage({ done, failed, total: urls.length });
    }
    port?.postMessage({ done, failed, total: urls.length, finished: true });
  });
});
