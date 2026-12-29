// Offline app-shell cache.  User ROMs and saves live in IndexedDB and are never
// fetched by this service worker or sent anywhere.
const VERSION = 'paradise-web-v20';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './xbrz.js',
  './menu-touch.js',
  './language.js',
  './six-field.js',
  './worker.js',
  './db.js',
  './audio.js',
  './modifier.js',
  './preview.js',
  './manifest.webmanifest',
  './pkg/paradise_wasm.js',
  './pkg/paradise_wasm_bg.wasm',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './MODIFIER.md',
  './analysis/Paramix-Studio.md',
  './analysis/ParaLab.md',
  './THIRD_PARTY_NOTICES.md',
  './LICENSE',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = (await caches.keys()).filter(key => key.startsWith('paradise-web-v'));
    const hadOldCache = keys.some((key) => key !== VERSION);
    await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
    // An already-open installed PWA keeps executing the previous app shell
    // until the new Service Worker takes over.  Reload same-scope windows once
    // when this activation replaced an older cache, so a deployed update is
    // picked up on the first reopen instead of needing a second launch.
    if (hadOldCache) {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if (client.url.startsWith(self.registration.scope)) {
          client.navigate(client.url).catch(() => {});
        }
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put('./index.html', copy)).catch(() => {});
          return response;
        }
      } catch (_) {
        // Offline, or the server is unreachable: use the cached app shell.
      }
      const cache = await caches.open(VERSION).catch(() => null);
      if (cache) {
        const direct = await cache.match(request);
        if (direct) return direct;
        const index = await cache.match('./index.html');
        if (index) return index;
        const root = await cache.match('./');
        if (root) return root;
      }
      return new Response(
        '<!doctype html><meta charset="utf-8"><title>Paradise Web 离线</title><p>离线缓存尚未准备好，请恢复网络后重试一次。</p>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      );
    })());
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => Response.error());
    }),
  );
});
