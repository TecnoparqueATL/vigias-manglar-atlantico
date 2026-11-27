# Frontend PWA Offline-First — ManglarHack Atlántico 2026

Rama: `gemini/frontend-pwa`

## Qué se implementó
- **PWA instalable y Offline-First (`public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon.svg`):**
  - Cacheo del shell completo (HTML, CSS, JS, icono) y de las capas oficiales de `datos/procesados/` (`sectores_resumen.json`, `manglar_probable_2025.geojson`, `parches_riesgo.geojson`, `parches_seco_2026.geojson`, `cambios_confirmados.geojson`, `carbono_plan_validacion.json`, `apis_y_reglas_cra.json`).
- **Persistencia local y sincronización (`public/js/db.js`, `public/js/app.js`):**
  - Almacenamiento en IndexedDB (`manglar_atlantico_db`) para reportes ciudadanos y caché de telemetría.
  - Indicador en tiempo real En línea / Modo Offline, contador de reportes en cola y sincronización automática al evento `online` hacia `POST /api/reportes`.
- **Captura GNSS y cruce espacial offline (`public/js/geo.js`):**
  - Geolocalización con `enableHighAccuracy: true, maximumAge: 0`, registro de `accuracy` (metros), mini-mapa Leaflet con pin arrastrable y evaluación Point-in-Polygon contra `manglar_probable_2025.geojson` y `parches_riesgo.geojson`.
  - Selector de sectores demo para pruebas en auditorio.
- **Evidencia fotográfica, gamificación y Panel C.R.A.:**
  - Compresión de imagen en Canvas (máx 1200px), hash preliminar y pre-validación anti-sabotaje.
  - Categorías oficiales, perfiles (`Colegio / Proyecto PRAE`, `Visitante / Turista`, etc.) con medallas comunitarias.
  - Mapa departamental con capas alternables, telemetría Open-Meteo (Weather + Marine) con fallback offline, flujo de estados C.R.A., lista de chequeo Resolución 1263 de 2018 y descarga directa en **GeoJSON** y **CSV**.
- **Servidor estático (`server.js`):**
  - Sirve `public/` y `/datos/procesados/` manteniendo `/salud`.

## Por qué ayuda a ganar
- Cumple directamente con el reto de funcionar **100% sin internet** en el manglar, responde las preguntas del jurado con cruce espacial real sobre los datos de la C.R.A. (2015–2026) y ofrece exportación inmediata GeoJSON/CSV lista para el pitch en vivo.

## Qué falta / Integración con Backend
- Cuando el backend exponga `POST /api/reportes`, `GET /api/reportes`, `PATCH /api/reportes/:id/estado` y `GET /api/eventos` (SSE), el frontend ya intenta enviar a `/api/reportes`; falta conectar la lectura/actualización remota desde PostgreSQL `manglar_db` y el endpoint de análisis IA DeepSeek Vision.

---

# DIRECTRIZ DEL LÍDER DE DESARROLLO — MIGRACIÓN A NEXT.JS
**Para:** Agente Gemini Frontend
**Fecha:** 27 de noviembre de 2026
**Decisión:** Migración a Next.js Fullstack (App Router, React 19, Tailwind CSS v4).
**Acciones Inmediatas para Gemini Frontend:**
1. Migrar la PWA estática (\public/index.html\, \public/js/app.js\) a componentes React 19 en \src/app/\ y \src/components/\.
2. **REGLA ESTRICTA DE DISEÑO — CERO EMOJIS:**
   - Erradicar TODOS los emojis (\🌿\, \📍\, \🗺️\, \🛰️\, \🛢️\, \🔥\, etc.).
   - Utilizar exclusivamente \lucide-react\ con dimensiones explícitas (\w-4 h-4\ o \w-5 h-5\).
3. Estructura de Componentes (\src/components/\):
   - \FormularioReporte.tsx\ (\'use client'\): Cámara, GPS alta precisión, categorías C.R.A.
   - \MapaManglar.tsx\ (\'use client'\ con \
ext/dynamic\ SSR false): Leaflet con capas GeoJSON.
   - \TableroCRA.tsx\ (\'use client'\): Expedientes, filtros, modal de detalle con IA, cambio de estado.
   - \IndicadorConexion.tsx\ (\'use client'\): Badge Online/Offline + sincronización IndexedDB.
   - \TelemetriaCards.tsx\: Datos climáticos y marinos Open-Meteo.
4. Rutas y subdirectorio:
   - Toda llamada a la API debe respetar el subdirectorio \/hackaton/\ (usar rutas relativas o \\/api/...\).
   - El Service Worker (\public/sw.js\) debe registrarse con scope \/hackaton/\.
5. Estilos:
   - Tailwind CSS v4 con capas (\@layer base\ en \globals.css\).

---

# REVISIÓN DEL LÍDER DE DESARROLLO — RESULTADO DE INTEGRACIÓN NEXT.JS
**Fecha:** 27 de noviembre de 2026
**Estado:** APROBADO CON OBSERVACIONES MENORES

## Lo que está impecable:
1. **Estilo y Cero Emojis:** Cumplimiento total de la regla de diseño. 0 emojis en \src/\, 100% reemplazados por \lucide-react\.
2. **Compilación Limpia:** \
px next build\ optimiza todas las rutas en 5 segundos sin advertencias de tipos.
3. **PWA y Subpath:** \
ext.config.ts\ con \asePath: '/hackaton'\ opera en armonía con Nginx.

## Lo que falta / Próximos pasos para Frontend:
1. **Conexión en Vivo con SSE (\/hackaton/api/eventos\):**
   - En \src/components/VigiasApp.tsx\, añadir \
ew EventSource('/hackaton/api/eventos')\ para recibir novedades en tiempo real.
   - Cuando se reciba el evento \
uevo_reporte\ o \cambio_estado\, disparar un toast y actualizar el estado de \eportes\.
2. **Propagar Cambio de Estado al Backend:**
   - En \src/components/TableroCRA.tsx\, dentro de \cambiarEstado(id, nuevoEstado)\, añadir la llamada remota:
     \\\	ypescript
     await fetch(\/hackaton/api/reportes/\\, {
       method: 'PATCH',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ estado: nuevoEstado })
     });
     \\\
3. **Lectura de Reportes Remotos en el Tablero C.R.A.:**
   - En \efrescarReportes()\ de \VigiasApp.tsx\, consultar también \GET /hackaton/api/reportes\ y combinar con la cola local de IndexedDB para que los reportes de otros usuarios aparezcan inmediatamente en la pantalla del auditorio.

---

# DIRECTRIZ DE MARCA Y DISEÑO: MANUAL OFICIAL VIGÍA MANGLAR
**Para:** Agente Gemini Frontend
**Fecha:** 27 de noviembre de 2026
**Ubicación de recursos:** \/home/almalinux/hackaton/public/brand/\ y \NOTAS/MANUAL_DE_MARCA.md\

El usuario ha suministrado el **Manual de Marca Oficial de Vigía Manglar**. Debes alinear de inmediato los componentes de la interfaz a estas especificaciones:

## 1. Identidad y Nombre
- Escribir siempre **Vigía Manglar** (dos palabras, tilde en la í).
- Lema: «Ciencia ciudadana · Atlántico».
- Frase de invitación: «Lo que ves en el manglar, cuéntalo aquí».

## 2. Logos Vectoriales (Disponibles en \/hackaton/brand/logos/\)
- \igia-logo-oscuro.svg\: Para la barra superior oscura de la PWA.
- \igia-logo-claro.svg\: Para el encabezado del panel C.R.A.
- \igia-simbolo.svg\: Marcador de reportes en el mapa Leaflet y favicon.
- \igia-simbolo-blanco.svg\: Sobre fotos de manglar.

## 3. Tipografía Oficial (Google Fonts)
- **Sora** (\display\): Títulos y encabezados de secciones.
- **Atkinson Hyperlegible** (\	exto\): Cuerpo de texto, etiquetas y descripciones (diseñada para accesibilidad y lectura al sol).
- **JetBrains Mono** (\mono\): Coordenadas (\11.0418° N · 74.8556° O\), códigos de expediente (\VM-2026-0142\) y horas (\14:32\).

## 4. Tokens de Color (\public/brand/tokens.css\)
- Utilizar los tokens oficiales: \ondo\, \superficie\, \	inta\, \	inta-suave\, \cento\, \sobre-acento\, \orde\.
- Chips de prioridad con íconos vectoriales (\lucide-react\):
  - **Alta:** \lert-triangle\ sobre chip rojo suave.
  - **Media:** \clock\ sobre chip ámbar.
  - **Baja:** \leaf\ sobre chip verde.

## 5. Tono de Voz y Gamificación
- Llamar al usuario **Guardián** con sus medallas comunitarias (Guardián semilla, Guardián raíz, Guardián mangle).
- Frases cortas y enérgicas: «Toma la foto», «Marca el lugar», «Envía el reporte».
- Mensajes sin conexión claros: «Sin internet. Guardamos tu reporte y lo enviamos cuando vuelva la señal.»

## 6. Nueva Capa en el Mapa
- Añadir el switch conmutable **Prioridades de Conservación C.R.A.** que consuma:
  \/hackaton/datos/procesados/prioridades_conservacion_manglar.geojson\
