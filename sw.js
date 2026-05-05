/* ═══════════════════════════════════════════
   ViaSirius — Service Worker
   Estratégia: Cache-first para assets estáticos,
   Network-first para fontes externas.
═══════════════════════════════════════════ */

const CACHE_NAME = 'viasirius-v2';
const CACHE_URLS = [
  '/',
  '/index.html',
  '/app.html',
  '/admin.html',
  '/montadora.html',
  '/entregador.html',
  '/financeiro.html',
  '/relatorio.html',
  '/utils.js',
  '/login.js',
  '/app.js',
  '/admin.js',
  '/montadora.js',
  '/entregador.js',
  '/financeiro.js',
  '/app.css',
  '/admin.css',
  '/montadora.css',
  '/entregador.css',
  '/financeiro.css',
  '/login.css',
  '/manifest.json',
];

// Instala e faz cache dos assets
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(CACHE_URLS).catch(err => {
        console.warn('[SW] Alguns assets não foram cacheados:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// Limpa caches antigos
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: Cache-first para assets locais
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // Fontes do Google: Network-first, fallback silencioso
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      fetch(event.request).catch(() => new Response('', { status: 503 }))
    );
    return;
  }

  // Libs externas (zxing, etc): Network-first com cache
  if (url.hostname !== location.hostname && url.hostname !== '') {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        fetch(event.request).then(res => {
          cache.put(event.request, res.clone());
          return res;
        }).catch(() => cache.match(event.request))
      )
    );
    return;
  }

  // Assets locais: Cache-first
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(res => {
        if (res && res.status === 200) {
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, res.clone()));
        }
        return res;
      }).catch(() => {
        // Offline fallback para páginas HTML
        if (event.request.destination === 'document') {
          return caches.match('/index.html');
        }
      });
    })
  );
});

// Atualização em segundo plano
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});
