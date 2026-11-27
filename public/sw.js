const CACHE_NAME = 'manglar-pwa-v6';

const APP_SHELL = [
  './',
  './manifest.webmanifest',
  './brand/logos/vigia-simbolo.svg',
  './brand/logos/vigia-logo-oscuro.svg',
  './brand/logos/vigia-logo-claro.svg',
  './images/hero-manglar.jpg',
  './datos/procesados/sectores_resumen.json',
  './datos/procesados/apis_y_reglas_cra.json',
  './datos/procesados/carbono_plan_validacion.json',
  './datos/procesados/cambios_confirmados.geojson',
  './datos/procesados/parches_riesgo.geojson',
  './datos/procesados/parches_seco_2026.geojson',
  './datos/procesados/manglar_probable_2025.geojson',
  './datos/procesados/prioridades_conservacion_manglar.geojson'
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

  // Solicitudes de API (incluyendo /hackaton/api/): Network-first
  if (url.pathname.includes('/api/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(JSON.stringify({ offline: true, error: 'Sin conexión a internet' }), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // Navegación HTML (Next.js App Router): Network-first para evitar chunks obsoletos tras deploys
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((resp) => {
          if (resp && resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(request).then((c) => c || caches.match('/hackaton/') || caches.match('./')))
    );
    return;
  }

  // App shell, datos GeoJSON y estáticos: Cache-first con revalidación en segundo plano
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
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
          return caches.match('/hackaton/') || caches.match('./');
        }
        return new Response('', { status: 503, statusText: 'Sin conexión' });
      });
    })
  );
});
