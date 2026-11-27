# Registro de Decisión Arquitectónica (ADR-003): Unificación en Next.js Fullstack + PostgreSQL

Estado: APROBADO Y DEFINITIVO (Opción B seleccionada por el usuario líder)
Fecha: 27 de noviembre de 2026
Autoridad: Aprobado por el líder del proyecto

---

## 1. Decisión Oficial: Next.js Fullstack (App Router) + PostgreSQL

Se adopta oficialmente la **Opción B: Next.js Fullstack unificado** para todo el proyecto.
Todos los agentes (Claude, Codex, Gemini) convergen en una única aplicación Next.js estructurada:

- **Framework:** Next.js (App Router, React 19 / Server & Client Components).
- **Estilos:** Tailwind CSS v4 con capas `@layer base` y tokens de color de manglar.
- **Iconografía:** `lucide-react` exclusivo con dimensiones explícitas (`w-4 h-4` o `w-5 h-5`). **ESTRICTAMENTE SIN EMOJIS** en la interfaz ni en el código.
- **Backend APIs:** Route Handlers tipados en `src/app/api/...` (`NextResponse.json()`).
- **Base de Datos:** PostgreSQL dedicada (`manglar_db`).
- **PWA / Offline-First:** Service Worker (`public/sw.js`), `manifest.webmanifest` e `IndexedDB` en cliente para funcionamiento en terreno sin señal y sincronización automática.
- **Puerto del Servidor:** Puerto `3100` (atendido por Nginx en `https://manglar.agroeve.com`).

Queda descartado el esquema dividido de dos servidores independientes (NestJS + NextJS) para no saturar memoria en el VPS ni requerir proxies adicionales en Nginx.

---

## 2. Estructura de Directorios del Proyecto Unificado

```
/home/gemini/manglar/
├── src/
│   ├── app/
│   │   ├── layout.tsx                # Layout principal, fuentes, metadata PWA
│   │   ├── page.tsx                  # Vista principal (Tabs: Reportar, Mapa, Tablero C.R.A.)
│   │   ├── api/
│   │   │   ├── reportes/
│   │   │   │   ├── route.ts          # POST (ingesta/sync lotes) y GET (filtros)
│   │   │   │   └── [id]/route.ts     # PATCH (cambio estado expediente C.R.A.)
│   │   │   ├── geo/
│   │   │   │   └── validar/route.ts  # POST Point-in-Polygon contra los 4 polígonos C.R.A.
│   │   │   ├── telemetria/
│   │   │   │   └── actual/route.ts   # GET Open-Meteo Weather + Marine en tiempo real
│   │   │   ├── exportar/
│   │   │   │   ├── geojson/route.ts  # GET Descarga GeoJSON abierta
│   │   │   │   └── csv/route.ts      # GET Descarga CSV estándar datos.gov.co
│   │   │   └── eventos/
│   │   │       └── route.ts          # GET Server-Sent Events (SSE) para el tablero
│   ├── components/
│   │   ├── FormularioReporte.tsx     # Client Component: Cámara en vivo, GPS, categorías
│   │   ├── MapaManglar.tsx           # Client Component: Leaflet con 4 sectores y pin arrastrable
│   │   ├── TableroCRA.tsx            # Client Component: Tabla de expedientes, filtros, modal IA
│   │   ├── IndicadorConexion.tsx     # Client Component: Badge Online/Offline + contador IndexedDB
│   │   └── ExportadorDatos.tsx       # Botones de exportación GeoJSON/CSV
│   ├── lib/
│   │   ├── db.ts                     # Pool de conexión a PostgreSQL (manglar_db)
│   │   ├── geoespacial.ts            # Point-in-Polygon (turf / raycasting) y Haversine
│   │   ├── validador-ia.ts           # Servicio DeepSeek Vision (prompt oficial C.R.A.)
│   │   └── telemetria.ts             # Cliente Open-Meteo con caché en memoria
├── public/
│   ├── sw.js                         # Service Worker PWA (precaché offline)
│   ├── manifest.webmanifest          # Manifest PWA instalable
│   ├── icons/                        # Iconos SVG de la aplicación
│   └── datos/                        # Capas GeoJSON de la C.R.A. cacheadas
├── datos/procesados/                 # GeoJSONs y series temporales oficiales C.R.A.
├── package.json
├── next.config.ts
├── tsconfig.json
└── NOTAS/
```

---

## 3. Guía de Migración Inmediata para Agentes

1. **Lógica de Backend:**
   - La lógica ya creada en `backend/services/geoespacial.js`, `validador_ia.js` y `telemetria.js` se traslada directamente a `src/lib/` y se expone a través de los Route Handlers en `src/app/api/.../route.ts`.
2. **Lógica de Frontend:**
   - Los componentes de la PWA (`public/index.html`, `app.js`, `geo.js`, `db.js`) se encapsulan como Client Components en `src/components/` con hooks de React, manteniendo `sw.js` en `public/`.
3. **Cero Emojis:**
   - Usar únicamente `lucide-react` para toda la iconografía de la aplicación (cámara, mapa, alertas, filtros, estados).

