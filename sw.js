// ============================================================
// TENNISYMAS — Service Worker v4.0
// Estrategia:
//   - Purga automática de cachés viejas al activar
//   - Network-First (no-cache) para HTML -> nunca sirve HTML viejo
//   - Cache-First para CSS/JS versionados (?v=...)
//   - Stale-While-Revalidate para imágenes/fuentes locales
//   - Sin caché para APIs externas, pagos, videos ni sw.js
// ============================================================

const CACHE_NAME = 'tm-static-v4.1';
const STATIC_ASSETS = [
    '/style.min.css?v=14.1',
    '/carousel.min.css?v=13.0',
    '/collections-style.min.css?v=11.0',
    '/checkout-style.min.css?v=5.0',
    '/script.min.js?v=23.1',
    '/collections-logic.min.js?v=38.0',
    '/checkout-engine-v3.min.js?v=2.0',
    '/images/logo-tm.png',
    '/images/favicon.webp',
    '/images/store-bg-1.webp'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache =>
            Promise.allSettled(
                STATIC_ASSETS.map(url =>
                    fetch(url, { cache: 'no-cache' }).then(res => {
                        if (res && res.ok) return cache.put(url, res);
                    }).catch(() => {})
                )
            )
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Solo cachear recursos del mismo origen; nunca interceptar APIs externas, pagos o analytics
    if (url.origin !== self.location.origin) return;

    // Nunca cachear el propio Service Worker ni videos pesados
    if (url.pathname === '/sw.js' || /\.(mov|mp4|webm)$/i.test(url.pathname)) return;

    const accept = event.request.headers.get('accept') || '';
    const isHTML = event.request.mode === 'navigate' || accept.indexOf('text/html') !== -1;

    if (isHTML) {
        // Network-First con revalidación HTTP para evitar HTML obsoleto en visitantes previos
        event.respondWith(
            fetch(event.request, { cache: 'no-cache' })
                .then(response => {
                    if (response && response.status === 200) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                    }
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    const isStaticAsset = /\.(css|js|webp|png|jpg|jpeg|svg|woff2|ico)$/i.test(url.pathname);
    if (!isStaticAsset) return;

    if (url.search && url.search.indexOf('v=') !== -1) {
        // Assets versionados (?v=...): Cache-First instantáneo
        event.respondWith(
            caches.match(event.request).then(cached => {
                if (cached) return cached;
                return fetch(event.request).then(response => {
                    if (response && response.status === 200) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                    }
                    return response;
                });
            })
        );
    } else {
        // Assets sin versión (imágenes locales): Stale-While-Revalidate
        event.respondWith(
            caches.match(event.request).then(cached => {
                const fetchPromise = fetch(event.request).then(response => {
                    if (response && response.status === 200) {
                        const clone = response.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
                    }
                    return response;
                }).catch(() => cached);
                return cached || fetchPromise;
            })
        );
    }
});
