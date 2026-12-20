const cachePrefix = `garam-hambar:${self.registration.scope}:`;
const cacheName = `${cachePrefix}2`;
const home = new URL('./', self.registration.scope).href;
const reader = new URL('index.html', home).href;
const assets = [
  new URL('manifest.webmanifest', home).href,
  new URL('icons/favicon.png', home).href,
  new URL('icons/garam-hambar-192.png', home).href,
  new URL('icons/garam-hambar-512.png', home).href
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([home, ...assets].map(url => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(cachePrefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function serveReader() {
  const cache = await caches.open(cacheName);
  let response;
  try {
    response = await fetch(home, { cache: 'no-cache' });
  } catch {
    return await cache.match(home) ?? Response.error();
  }
  if (response.ok) {
    try { await cache.put(home, response.clone()); }
    catch { /* Cache penuh tidak menghalangi pembacaan secara online. */ }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  if (request.mode === 'navigate' && (url.href === home || url.href === reader)) {
    event.respondWith(serveReader());
  } else if (assets.includes(url.href)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      await cache.match(url.href) ?? fetch(request)));
  }
});

self.addEventListener('message', event => {
  if (event.data === 'activate-update') {
    event.waitUntil(self.skipWaiting());
  } else if (event.data === 'check-reader-update') {
    event.waitUntil((async () => {
      try {
        const cache = await caches.open(cacheName);
        const [saved, fresh] = await Promise.all([
          cache.match(home),
          fetch(home, { cache: 'no-cache' })
        ]);
        if (!saved || !fresh.ok) return;
        const [cachedText, freshText] = await Promise.all([saved.text(), fresh.text()]);
        if (cachedText !== freshText) event.source?.postMessage('reader-update');
      } catch { /* Kembali online atau membuka ulang situs akan mencoba lagi. */ }
    })());
  }
});
