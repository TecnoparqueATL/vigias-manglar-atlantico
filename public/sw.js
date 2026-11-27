const CACHE_NAME = 'manglar-pwa-v4';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon.svg',
  './images/hero-manglar.jpg',
  './images/manglar-caribe.jpg',
  './images/ciencia-ciudadana.jpg',
  './js/db.js',
  './js/geo.js',
  './js/app.js',
  './datos/procesados/sectores_resumen.json',
  './datos/procesados/apis_y_reglas_cra.json',
  './datos/procesados/carbono_plan_validacion.json',
  './datos/procesados/cambios_confirmados.geojson',
  './datos/procesados/parches_riesgo.geojson',
  './datos/procesados/parches_seco_2026.geojson',
  './datos/procesados/manglar_probable_2025.geojson'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) => console.warn('[SW] No se pudo cachear:', url, err))
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // API requests: network-first, no stale cache error
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(JSON.stringify({ offline: true, data: [] }), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // App shell, datos locales y tiles de mapa: cache-first con actualización en segundo plano
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        // Revalidar en background si hay red
        if (url.origin === self.location.origin) {
          fetch(request).then((resp) => {
            if (resp && resp.ok) {
              caches.open(CACHE_NAME).then((c) => c.put(request, resp.clone()));
            }
          }).catch(() => {});
        }
        return cached;
      }

      return fetch(request).then((resp) => {
        if (resp && (resp.ok || resp.type === 'opaque')) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone));
        }
        return resp;
      }).catch(() => {
        if (request.mode === 'navigate') {
          return caches.match('/index.html');
        }
        return new Response('', { status: 503, statusText: 'Sin conexión' });
      });
    })
  );
});
