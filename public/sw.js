// Service worker per installabilità PWA.
// Navigazioni (index.html): network-first, così i deploy arrivano subito
// — con cache-first la PWA installata su iPhone restava inchiodata alla
// versione del giorno dell'installazione (asset con hash vecchi → UI rotta).
// Asset statici (hash nel nome): cache-first con riempimento a runtime.
const CACHE = 'sportlands-v1';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/'])));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return;

  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy)));
          return res;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  e.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy)));
          }
          return res;
        })
    )
  );
});
