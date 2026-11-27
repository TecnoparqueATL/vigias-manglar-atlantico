# Recursos Extraídos del Visor C.R.A. (`manglarcra.netlify.app`)

Datos reales del monitoreo satelital 2015–2026 de los manglares del departamento del Atlántico extraídos del portal `https://manglarcra.netlify.app/` y estructurados para uso inmediato por todo el equipo multi-agente.

## Estructura de carpetas

### 1. `procesados/` (Listos para backend, PostgreSQL, mapas Leaflet/Mapbox y gráficas)
Todas las capas `.geojson` ya están reproyectadas desde UTM 18N (`orig: [461700, 1232920]`) a **WGS84 (`EPSG:4326`, `[lon, lat]`)**.

* **`sectores_resumen.json`**: Los 4 sectores oficiales de manglar del Atlántico (`Mallorquín – Bocas de Ceniza`, `Puerto Colombia – Balboa – Puerto Velero`, `Tubará – Juan de Acosta`, `Totumo – Astilleros – Galerazamba`) con hectáreas probables/seguras/por revisar, pérdida/ganancia, altura del dosel (mediana y p90), `bbox_wgs84` y `centro_wgs84`.
* **`series_temporales.json`**:
  * `area_anual_ha`: área total anual 2016–2026 (`800.6` → `774.8 ha`).
  * `indices_dosel_trimestral`: 176 registros (`2015Q4`–`2026Q3`) de verdor (NDVI) y humedad (NDMI) por sector.
  * `anomalias_dosel_trimestral`: 176 registros de anomalías del dosel.
  * `agua_cienagas_trimestral`: 171 registros (`2015Q4`–`2026Q3`) de espejo de agua y turbidez para las 5 ciénagas (`Mallorquín`, `Totumo`, `Balboa`, `Manatíes`, `El Salado`).
  * `clima_ideam_cortissoz`: 113 meses (`2015-10`–`2026-10`) de temperatura y anomalía de la estación automática IDEAM Aeropuerto Ernesto Cortissoz (`0029045190`).
  * `oni_noaa`: serie del índice ONI (El Niño / La Niña).
  * `presion_antropica` y `alteracion_anillos`: presión urbana/agrícola en anillos (`0–0.5 km`, `0.5–1 km`, `1–5 km`, `5–10 km`).
* **`carbono_plan_validacion.json`**: Carbono azul (`125,000 tC` base, desglose suelo/biomasa aérea/raíces y enterramiento por ciénaga), zonificación del Plan de Manejo de la C.R.A. (`19,834 ha`, `5,199` polígonos), métricas de validación del modelo (325 puntos, F1, AUC, importancia de variables), y riesgo/sequía por sector.
* **`cambios_confirmados.geojson`**: 20 polígonos georreferenciados de cambios confirmados (14 pérdidas y 6 ganancias).
* **`parches_riesgo.geojson`**: 10 parches críticos con índice de riesgo, amenaza, vulnerabilidad y causa principal.
* **`parches_seco_2026.geojson`**: 10 parches críticos con anomalía de sequía del dosel (El Niño 2026).
* **`manglar_probable_2025.geojson`**: Polígono vectorial completo del manglar probable del Atlántico (`774.8 ha`).
* **`apis_y_reglas_cra.json`**: Catálogo de APIs públicas en vivo descubiertas en el sitio (INVEMAR ArcGIS REST, IDEAM Datos Abiertos `sbwg-7ju4`, NOAA ONI), estados del flujo C.R.A., colores del Plan de Manejo y listas de chequeo de la Resolución 1263 de 2018.

### 2. `raw/` (Archivos originales sin modificar)
* `core.json` (1.17 MB): dataset maestro completo del visor.
* `est.json` (1.51 MB): extensión anual histórica de manglar.
* `capas.json`: metadatos de capas del workflow.
* `plan.png` y `relieve.jpg`: mapas raster del Plan de Manejo y relieve del Atlántico.
