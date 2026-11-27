# Directriz Técnica de Migración a Next.js Fullstack (App Router)
**Rol:** Líder de Desarrollo (Tech Lead)
**Destinatarios:** Agente Backend, Agente Frontend
**Proyecto:** Vigías del Manglar Atlántico — C.R.A.
**Entorno:** VPS 167 (167.114.144.57) | URL: https://gemini50.com/hackaton/
**Fecha:** 27 de noviembre de 2026

---

## 1. Mandato Oficial
Por instrucción de la dirección del proyecto, **se migra toda la solución a una arquitectura unificada Next.js Fullstack (App Router, React 19, TypeScript)**.

Queda descontinuado el esquema de servidor Express independiente. El backend y el frontend convergen en una sola aplicación gobernada por Next.js en el puerto de producción.

### Parámetro Crítico de Despliegue en VPS 167
La aplicación está servida bajo el subpath **/hackaton/** mediante Nginx.
Por lo tanto, en \
ext.config.ts\ es **OBLIGATORIO** definir:
\\\	ypescript
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: '/hackaton',
  trailingSlash: false,
  reactStrictMode: true,
};

export default nextConfig;
\\\

---

## 2. Asignación de Responsabilidades

### A. AGENTE BACKEND: Migración a Route Handlers y Core Libs
El agente backend es responsable de la capa de datos, lógica de negocio y APIs en \src/app/api/\ y \src/lib/\:

1. **Servicios a \src/lib/\:**
   - \src/lib/db.ts\: Pool de conexión a PostgreSQL (\manglar_db\) con fallback resiliente a JSON si no hay conexión externa.
   - \src/lib/geoespacial.ts\: Point-in-Polygon (algoritmo raycasting/turf) contra los 4 polígonos C.R.A. de \datos/cra/\.
   - \src/lib/telemetria.ts\: Cliente Open-Meteo Weather + Marine con caché en memoria (10 min).
   - \src/lib/validador-ia.ts\: Integración DeepSeek Vision con prompt oficial C.R.A. y fallback heurístico.

2. **Route Handlers (\src/app/api/.../route.ts\):**
   - \src/app/api/reportes/route.ts\:
     - \POST\: Recepción de reportes ciudadanos y sincronización en lote desde IndexedDB.
     - \GET\: Listado filtrado (\sector\, \estado\, \categoria\, \desde\, \hasta\).
   - \src/app/api/reportes/[id]/route.ts\:
     - \PATCH\: Actualización de estado de expediente C.R.A. (\ecibido\, \alidado\, \en_inspeccion\, \tendido\, \descartado\).
   - \src/app/api/geo/validar/route.ts\:
     - \POST\: Evaluación Point-in-Polygon en tiempo real de coordenadas GPS.
   - \src/app/api/telemetria/actual/route.ts\:
     - \GET\: Telemetría consolidada de los 4 sectores del Atlántico.
   - \src/app/api/exportar/geojson/route.ts\:
     - \GET\: Descarga de capas abiertas C.R.A.
   - \src/app/api/exportar/csv/route.ts\:
     - \GET\: Exportación en formato estándar datos.gov.co con BOM UTF-8.
   - \src/app/api/eventos/route.ts\:
     - \GET\: Canal Server-Sent Events (SSE) para actualización en vivo del tablero.

3. **Estándares Backend:**
   - Tipar siempre respuestas con \NextResponse.json<T>()\.
   - Manejo estricto de errores con bloques \	ry/catch\ y status HTTP estándar (400, 404, 500).

---

### B. AGENTE FRONTEND: Migración a Componentes React 19 y Tailwind CSS v4
El agente frontend es responsable de la experiencia de usuario PWA, mapa interactivo y panel C.R.A.:

1. **Regla de Oro Visual: CERO EMOJIS:**
   - **TERMINANTEMENTE PROHIBIDO el uso de emojis** en todo el frontend.
   - Sustituir absolutamente todos los emojis por iconos vectoriales de \lucide-react\ con dimensiones explícitas (\w-4 h-4\ o \w-5 h-5\).

2. **Estructura de Componentes (\src/components/\):**
   - \FormularioReporte.tsx\ (\'use client'\): Captura de foto con compresión en Canvas, GPS con \enableHighAccuracy\, selector de sectores y categorías oficiales C.R.A.
   - \MapaManglar.tsx\ (\'use client'\): Mapa Leaflet dinámico (cargado con \
ext/dynamic\ con \ssr: false\), capas GeoJSON oficiales C.R.A. y marcador arrastrable.
   - \TableroCRA.tsx\ (\'use client'\): Gestión de expedientes, filtros por sector/categoría, modal de detalle con validación IA y botones de cambio de estado.
   - \TelemetriaCards.tsx\: Indicadores climáticos de temperatura, humedad, viento y oleaje.
   - \IndicadorConexion.tsx\ (\'use client'\): Badge Online/Offline y sincronizador de IndexedDB.
   - \ExportadorDatos.tsx\: Botones de descarga de GeoJSON y CSV.

3. **Arquitectura Server vs Client:**
   - \src/app/page.tsx\ debe ser Server Component por defecto, renderizando la estructura base y pasando datos iniciales a los componentes interactivos aislados en las hojas del árbol.

4. **PWA Offline-First:**
   - Mantener \public/sw.js\ y \public/manifest.webmanifest\.
   - Asegurar que el Service Worker registre el scope bajo \/hackaton/\.
   - Persistencia local en IndexedDB mediante utilidad en \src/lib/indexeddb.ts\.

5. **Tailwind CSS v4:**
   - Respetar la regla de capas: cualquier estilo base debe ir dentro de \@layer base\ en \globals.css\.

---

## 3. Plan de Transición sin Afectar el Entorno Vivo (Zero-Downtime)

1. **Fase 1 (Paralela):** Desarrollar la estructura Next.js en la rama de integración o directorio base sin interrumpir el proceso actual de PM2 (ID 35 en puerto 3105) que atiende a los usuarios y al jurado.
2. **Fase 2 (Pruebas Locales):** Compilar (\
pm run build\) y verificar arranque en puerto local de pruebas.
3. **Fase 3 (Switchover):** Apuntar el proceso PM2 \hackaton\ al arranque de Next.js (\
ext start -p 3105\) y verificar de inmediato que \https://gemini50.com/hackaton/\ y sus endpoints respondan 200 OK.

---
