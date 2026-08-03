/*
 * Service worker della PWA SportLands.
 *
 * Strategia (pensata per una PWA mappa installata su mobile):
 *  - Navigazioni (index.html): NETWORK-FIRST. I deploy arrivano subito —
 *    con cache-first la PWA installata su iPhone restava inchiodata alla
 *    versione del giorno dell'installazione (asset con hash vecchi → UI rotta).
 *    Offline si ricade sulla shell in cache.
 *  - Asset statici con hash (JS/CSS/img del build): CACHE-FIRST (immutabili),
 *    con riempimento a runtime e limite di dimensione per non gonfiare lo storage.
 *  - Font Google (cross-origin): CACHE-FIRST in una cache dedicata, così i
 *    testi restano corretti anche offline.
 *  - Tiles della mappa e chiamate API/Supabase: NON gestite (sempre rete).
 *
 * Il numero di versione va alzato a ogni cambiamento di questo file per
 * forzare la pulizia delle cache vecchie in `activate`.
 */
const VERSION = 'v2';
const SHELL_CACHE = `sportlands-shell-${VERSION}`;
const ASSET_CACHE = `sportlands-assets-${VERSION}`;
const FONT_CACHE = `sportlands-fonts-${VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, ASSET_CACHE, FONT_CACHE];

// Shell minima precaricata: garantisce l'avvio offline e l'icona corretta.
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
];

// Tetto di elementi nella cache degli asset a runtime: evita che gli hash
// dei vecchi deploy si accumulino all'infinito.
const ASSET_CACHE_LIMIT = 80;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      // addAll fallirebbe in blocco se un file manca: li aggiungo singolarmente.
      Promise.all(
        SHELL_ASSETS.map((url) =>
          cache.add(url).catch(() => {
            /* un asset mancante non deve bloccare l'installazione */
          })
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !CURRENT_CACHES.includes(k)).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

// Consente all'app di forzare l'attivazione di un SW in attesa (aggiornamenti).
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

/** Mantiene la cache degli asset entro il limite (rimuove i più vecchi). */
async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  for (let i = 0; i < keys.length - maxEntries; i++) {
    await cache.delete(keys[i]);
  }
}

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // ---- Navigazioni: network-first con fallback alla shell offline. ----
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.put('/', copy)));
          return res;
        })
        .catch(async () => (await caches.match('/')) || Response.error())
    );
    return;
  }

  // ---- Font Google (cross-origin): cache-first in cache dedicata. ----
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        try {
          const res = await fetch(request);
          if (res.ok || res.type === 'opaque') cache.put(request, res.clone());
          return res;
        } catch {
          return cached || Response.error();
        }
      })
    );
    return;
  }

  // Oltre lo stesso origine (tiles mappa, API, Supabase): sempre rete.
  if (url.origin !== self.location.origin) return;

  // ---- Asset statici same-origin: cache-first + refresh a runtime. ----
  event.respondWith(
    caches.open(ASSET_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const res = await fetch(request);
        if (res.ok && res.type === 'basic') {
          cache.put(request, res.clone());
          event.waitUntil(trimCache(ASSET_CACHE, ASSET_CACHE_LIMIT));
        }
        return res;
      } catch {
        return cached || Response.error();
      }
    })
  );
});
