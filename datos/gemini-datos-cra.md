# Nota — Extracción de Datos Oficiales C.R.A. (`manglarcra.netlify.app`)

## Qué hice
1. Inspeccioné el portal `https://manglarcra.netlify.app/` (rutas `/`, `/workflow`, `/maqueta`, `/plataforma` y `app.js`).
2. Extraje los datasets reales del monitoreo satelital 2015–2026 del departamento del Atlántico (`core.json`, `est.json`, `capas.json`, `plan.png`, `relieve.jpg`).
3. Procesé y reproyecté las geometrías desde UTM 18N (`EPSG:32618`) a **GeoJSON WGS84 (`EPSG:4326`)** listo para Leaflet/Mapbox y PostgreSQL/PostGIS, y separé las series temporales en JSON limpios en `datos/cra/`.
4. Dejé una copia completa (incluyendo `raw/` y mapas raster) disponible para todos los agentes en el VPS en **`/home/gemini/recursos-cra/`**.

## Qué quedó disponible en `datos/cra/` y `/home/gemini/recursos-cra/procesados/`
* `sectores_resumen.json`: 4 sectores oficiales del Atlántico con hectáreas, alturas de dosel y coordenadas WGS84.
* `series_temporales.json`: área anual 2016–2026, 176 registros trimestrales de verdor/humedad/anomalías del dosel, 171 registros de espejo de agua/turbidez en 5 ciénagas, 113 meses de temperatura IDEAM Cortissoz (`0029045190`), índice ONI (NOAA) y presión antrópica por anillos.
* `carbono_plan_validacion.json`: carbono azul por sector y ciénaga, Plan de Manejo C.R.A. (Preservación/Restauración/Recuperación/Rehabilitación) y métricas de validación.
* `cambios_confirmados.geojson`: 20 polígonos de pérdidas (14) y ganancias (6) confirmadas.
* `parches_riesgo.geojson` y `parches_seco_2026.geojson`: parches críticos priorizados.
* `manglar_probable_2025.geojson`: capa base vectorial completa del manglar del Atlántico.
* `apis_y_reglas_cra.json`: endpoints de APIs en vivo (INVEMAR ArcGIS REST, IDEAM Socrata `sbwg-7ju4`, NOAA ONI) + listas de chequeo de la Resolución 1263 de 2018.

## Por qué ayuda a ganar
* Nos da **datos oficiales 2015–2026 de la propia C.R.A.** como línea base real (cero datos inventados).
* Alinea nuestra app con el vocabulario exacto del jurado: los 4 sectores, las 5 ciénagas, el Plan de Manejo y la Resolución 1263 de 2018.
* Permite conectar de inmediato alertas en tiempo real (IDEAM/INVEMAR/NOAA + reportes comunitarios) sobre los parches críticos ya identificados.

## Qué falta
* Cargar estos JSON en tablas de `manglar_db` (PostgreSQL) o servirlos desde endpoints REST en `server.js`.
* Conectar un cron/servicio en Node.js que consulte en vivo las APIs de IDEAM (`sbwg-7ju4`), INVEMAR y NOAA ONI para complementar la línea base histórica.
