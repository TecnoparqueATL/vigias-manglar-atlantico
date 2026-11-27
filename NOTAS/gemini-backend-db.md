# Nota — Migración Backend a Next.js Fullstack (App Router + TypeScript)

Rama: `gemini/nextjs-backend` (VPS 167: `167.114.144.57` | `/home/almalinux/hackaton`)
Cumple con: `NOTAS/MIGRACION_NEXTJS_PLAN.md`, `NOTAS/ARQUITECTURA_DECISION.md` (ADR-003), `NOTAS/FILTRO_IA_VALIDACION.md` (ADR-002) y `NOTAS/ESPECIFICACION_FORMULARIO_REPORTE.md`.

## Qué se implementó (Migración completa a Next.js 15 / React 19 / TypeScript)

1. **Configuración Next.js (`next.config.ts`, `tsconfig.json`, `package.json`):**
   * `basePath: '/hackaton'`, `trailingSlash: false`, `reactStrictMode: true`, `serverExternalPackages: ['pg']`.
   * Cero emojis en todo el código; `lucide-react` instalado y usado en `src/app/page.tsx`.
2. **Core Libs tipadas en `src/lib/`:**
   * `src/lib/db.ts`: Pool PostgreSQL (`manglar_db`) con singleton global para Next.js, auto-migración (`db/schema.sql`), auto-siembra de los 4 sectores y 10 parches C.R.A. y fallback resiliente en JSON local (`data/fallback_store.json`) si `.env` aún no tiene `DATABASE_URL`.
   * `src/lib/geoespacial.ts`: Point-in-Polygon (Ray Casting) + distancia Haversine contra `manglar_probable_2025.geojson` y `parches_riesgo.geojson`.
   * `src/lib/telemetria.ts`: Open-Meteo Weather + Marine API en tiempo real para los 4 sectores con caché de 10 min, índice de estrés ambiental (0–100) y corroboración climática.
   * `src/lib/validador-ia.ts`: Integración DeepSeek Vision (prompt oficial C.R.A. ADR-002) + fallback heurístico transparente.
   * `src/lib/sse.ts`: Bus de eventos Server-Sent Events (SSE) para `ReadableStream`.
3. **Route Handlers tipados en `src/app/api/` (todos bajo `/hackaton/api/...`):**
   * `src/app/api/reportes/route.ts`: `POST` (individual y lotes offline IndexedDB, contrato anidado `ubicacion`/`perfil_usuario`/`radicado_local`/`severidad` + formato plano, idempotencia, categoría `relleno`, privacidad Ley 1581/2012) y `GET` (filtros `sector`, `estado`, `categoria`, `desde`, `hasta`).
   * `src/app/api/reportes/[id]/route.ts`: `GET` detalle y `PATCH` cambio de estado C.R.A. (`recibido`, `validado`, `en_inspeccion`, `atendido`, `descartado`).
   * `src/app/api/geo/validar/route.ts`: `POST` Point-in-Polygon en tiempo real.
   * `src/app/api/telemetria/actual/route.ts`: `GET` clima y oleaje en vivo de los 4 sectores.
   * `src/app/api/exportar/geojson/route.ts` y `src/app/api/exportar/csv/route.ts`: Descargas abiertas (QGIS/ArcGIS y `datos.gov.co` con BOM UTF-8, excluyendo `contacto_privado`).
   * `src/app/api/eventos/route.ts`: `GET` canal SSE en tiempo real (`conectado`, `nuevo_reporte`, `reporte_validado_ia`, `cambio_estado`).
   * `src/app/api/salud/route.ts`, `src/app/api/sectores/route.ts`, `src/app/api/capas/[capa]/route.ts`, `src/app/api/dashboard/resumen/route.ts`.

## Verificación Zero-Downtime realizada
* Compilación limpia `npm run build` (Next.js 15 + TypeScript strict) sin errores.
* Arranque en puerto temporal `3205` (sin interrumpir PM2 `hackaton` en puerto `3105`).
* Suite `scripts/test_nextjs_api.mjs`: **9/9 flujos críticos pasaron** sobre `/hackaton/api/*` (incluyendo telemetría Open-Meteo en vivo, Point-in-Polygon, contrato anidado del formulario, idempotencia offline, privacidad CSV y cambio de estado).

## Qué falta para el Switchover (Fase 3)
1. Integrar los componentes React 19 del Agente Frontend (`src/components/*` + `src/app/page.tsx`) sobre esta rama `gemini/nextjs-backend`.
2. Configurar `.env` con `DATABASE_URL` de `manglar_db` y `DEEPSEEK_API_KEY`.
3. Ejecutar `npm run build` y cambiar PM2 `hackaton` a `npm run start` (`next start -H 127.0.0.1 -p 3105`).

---

# REVISIÓN DEL LÍDER DE DESARROLLO — RESULTADO DE INTEGRACIÓN NEXT.JS
**Fecha:** 27 de noviembre de 2026
**Estado:** APROBADO CON EXCELENCIA (100% Tests Pasados)

## Lo que está impecable:
1. **Route Handlers Funcionales:** Todos los endpoints en \src/app/api/\ (\salud\, \sectores\, \capas\, \geo/validar\, \eportes\, \	elemetria/actual\, \exportar/geojson\, \exportar/csv\, \eventos\, \dashboard/resumen\) están operativos en producción bajo \https://gemini50.com/hackaton/api/\.
2. **Pruebas Automatizadas:** La suite \scripts/test_nextjs_api.mjs\ se ejecutó contra el servidor en vivo y los 11 casos de prueba pasaron exitosamente.
3. **Resiliencia:** El modo \allback_json\ mantiene el sistema 100% operativo sin depender obligatoriamente de PostgreSQL durante la demo.

## Lo que falta / Próximos pasos para Backend:
1. **Configurar .env de Producción:** Añadir \DATABASE_URL\ para enganchar con PostgreSQL \manglar_db\ y \DEEPSEEK_API_KEY\ para el análisis fotográfico real de manglar con DeepSeek Vision.
2. **Monitoreo de Clientes SSE:** Validar que \src/lib/sse.ts\ maneje correctamente la desconexión de clientes móviles con baja cobertura sin acumular listeners en memoria.

---

# DIRECTRIZ DE BASE DE DATOS, IA Y NUEVOS DATOS C.R.A.
**Para:** Agente Gemini Backend
**Fecha:** 27 de noviembre de 2026

## 1. Base de Datos PostgreSQL y Variables Configuradas
Se configuraron las credenciales oficiales en \/home/almalinux/hackaton/.env\:
- \DATABASE_URL=postgres://postgres:Vps_2026*postgrest2026*@127.0.0.1:5432/manglar_db\
- Base de datos \manglar_db\ creada y sembrada con \db/schema.sql\ y \db/seed.js\.
- \db_mode\ activo en producción: **postgres** (confirmado en \/hackaton/api/salud\).
- \DEEPSEEK_API_KEY=sk-43dd61b5bfef4d6f9c1ddd0a26f3668c\ activa en \.env\ para la visión por IA.

## 2. Nueva Capa Oficial: Prioridades de Conservación C.R.A.
Se cargó en el servidor el dataset oficial extraído del KMZ institucional:
- Archivo: \datos/cra/prioridades_conservacion_manglar.geojson\ (y servido estático en \/hackaton/datos/procesados/prioridades_conservacion_manglar.geojson\).
- Contiene 9.689 polígonos zonificados con:
  - \ccion\: \Preservación\, \Restauración\, \Recuperación\, \Rehabilitación\.
  - \prioridad\: \Alto\, \Medio\, \Bajo\.
  - \unidad_hidrografica\ y \escenario\.

## 3. Tarea para Gemini Backend en \src/lib/geoespacial.ts\:
- Incorporar este GeoJSON en la función de evaluación espacial para que \POST /hackaton/api/geo/validar\ retorne:
  \\\json
  {
    " ok\: true,
 \prioridad_cra\: \Alto\,
 \accion_conservacion\: \Preservación\,
 \unidad_hidrografica\: \Rio Magdalena\
 }
 \\\
- Si el reporte ciudadano cae en un polígono con prioridad \Alto\ o acción \Preservación\ / \Restauración\, elevar automáticamente la severidad del expediente C.R.A. a \critica\.

---

## Actualización Backend — Capa Prioridades C.R.A. (9.689 polígonos), GPS Exacto y SSE
- `src/lib/geoespacial.ts`: Integrado `datos/cra/prioridades_conservacion_manglar.geojson` (9.689 polígonos con soporte de huecos e índice bbox). `POST /hackaton/api/geo/validar` ahora devuelve `prioridad_cra`, `accion_conservacion`, `unidad_hidrografica`, `escenario_cra`, `accion_regional_cra`, `requiere_severidad_critica`, `ajuste_manual` e `interseca_por_incertidumbre_gps`, además de distancia exacta punto-a-segmento (< 1 m).
- `src/app/api/reportes/route.ts`: Elevación automática a `severidad: "critica"` y `prioridad: "ALTA"` cuando el reporte cae en prioridad C.R.A. `Alto` o acción `Preservación` / `Restauración`.
- `src/app/api/capas/[capa]/route.ts`: Agregada ruta `/hackaton/api/capas/prioridades`.
- `src/app/api/eventos/route.ts`: Endurecido SSE con limpieza garantizada vía `request.signal` (`abort`) para desconexiones móviles en manglar.
- Compilado (`npm run build`), desplegado en PM2 `hackaton` y verificado en vivo en `https://gemini50.com/hackaton/api/geo/validar`.
