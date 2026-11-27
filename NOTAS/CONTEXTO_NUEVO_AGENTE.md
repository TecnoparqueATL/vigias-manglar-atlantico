# CONTEXTO GENERAL DEL PROYECTO — PARA AGENTES Y DESARROLLADORES

> **Proyecto:** Vigías del Manglar Atlántico (Marca Oficial: *Vigía Manglar*)  
> **Evento / Cliente:** ManglarHack Atlántico 2026 — Corporación Autónoma Regional del Atlántico (C.R.A.)  
> **Servidor de Producción:** VPS 167 OVH (`167.114.144.57`, usuario `almalinux`, puerto SSH `54321`)  
> **URL Pública Oficial:** `https://gemini50.com/hackaton/`  
> **Proceso PM2:** ID `36` (`hackaton`) en puerto interno `3105`  
> **Directorio en Servidor:** `/home/almalinux/hackaton`  

---

## 1. MISIÓN Y OBJETIVO DEL SISTEMA
Plataforma Fullstack PWA (Progressive Web App) para el monitoreo participativo, alerta temprana satelital y telemetría hidrobiológica de los ecosistemas de manglar del departamento del Atlántico (Ciénaga de Mallorquín, Bocas de Ceniza, Puerto Colombia, Tubará, Juan de Acosta y Ciénaga del Totumo / Galerazamba).

El sistema articula a tres actores:
1. **Guardianes Comunitarios (Pescadores, Colegios PRAE, Turistas, Comunidad Costera):** Crean reportes georreferenciados en terreno de afectaciones (tala, contaminación, sedimentación, mortandad) incluso sin conexión a internet.
2. **Red de Telemetría IoT:** 9 estaciones telemétricas con balizas en tiempo real que miden calidad del agua (salinidad, temperatura, pH, conductividad y sólidos totales disueltos).
3. **C.R.A. (Corporación Autónoma Regional del Atlántico):** Inspectores y analistas ambientales que acceden a un panel autenticado para auditar, validar y convertir reportes en expedientes sancionatorios oficiales bajo la Resolución C.R.A. 1263 de 2018.

---

## 2. INFRAESTRUCTURA Y SERVIDOR

| Parámetro | Valor de Producción |
| :--- | :--- |
| **IP Servidor VPS** | `167.114.144.57` |
| **Acceso SSH** | `ssh -p 54321 almalinux@167.114.144.57` |
| **Directorio** | `/home/almalinux/hackaton` |
| **Base de Datos** | PostgreSQL 16 (`manglar_db`, usuario `postgres`, puerto 5432) |
| **IA / Visión** | DeepSeek API (`sk-43dd61b5bfef4d6f9c1ddd0a26f3668c`) |
| **Reverse Proxy** | Nginx (`/etc/nginx/conf.d/subprojects/hackaton.inc`) -> `http://127.0.0.1:3105/` |
| **Gestor de Procesos** | PM2 (proceso `hackaton`, ID `36`) |
| **Comando de Arranque** | `next start -p 3105` |
| **Next.js BasePath** | `/hackaton` (obligatorio para alinearse con Nginx) |

---

## 3. ARQUITECTURA DE SOFTWARE (NEXT.JS FULLSTACK)

El proyecto está 100% unificado en **Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS**:

### Frontend
- **`src/app/page.tsx`**: Página principal que carga `VigiasApp.tsx`.
- **`src/components/VigiasApp.tsx`**: Orquestador principal de la interfaz con 4 vistas:
  1. `reportar`: Formulario ágil para celulares con GPS de 1 toque.
  2. `mapa`: Visor satelital Sentinel-2 (2015–2026), capas C.R.A. y telemetría.
  3. `sensores`: Cuadrícula en vivo de las 9 estaciones telemétricas IoT con métricas hidrológicas.
  4. `cra`: Panel institucional protegido por login.
  - **Barra Móvil Fija (`<nav className="md:hidden fixed bottom-0...">`)**: Diseñada con ergonomía de pulgar para dispositivos móviles.
- **`src/components/MapaManglar.tsx`**: Visor Leaflet (`next/dynamic`, `ssr: false`) con renderizado de polígonos C.R.A., balizas pulsantes SVG de sensores y pines de reportes comunitarios.
- **`src/components/FormularioReporte.tsx`**: Flujo rápido táctil de 3 pasos (Foto con botón grande -> GPS automático con evaluación de proximidad a manglar -> Envío a IndexedDB/API).
- **`src/components/TableroCRA.tsx`**:
  - Módulo de autenticación (Login institucional para funcionarios C.R.A., con botones de acceso rápido demo para evaluadores).
  - Bandeja de entrada de denuncias con filtros en tiempo real (Sector, Prioridad, Estado).
  - Cambiador de estado del expediente (`recibido`, `en_inspeccion`, `validado`, `atendido`, `descartado`) conectado a la base de datos PostgreSQL.
  - Modal de expediente técnico oficial con checklist de la Resolución 1263 de 2018.
- **`src/lib/indexeddb.ts`**: Almacenamiento local offline en el navegador para garantizar que ningún reporte se pierda en zonas sin cobertura celular.

### Backend (Route Handlers en Next.js)
- **`/hackaton/api/salud`**: Healthcheck (`{"ok":true, "db_mode":"postgres"}`).
- **`/hackaton/api/sensores`**: Retorna las 9 estaciones IoT con telemetría en tiempo real de salinidad, temperatura de agua, pH, conductividad y sólidos totales disueltos (TDS).
- **`/hackaton/api/reportes`**: `GET` (listar reportes) y `POST` (crear reporte con validación geoespacial y evaluación por IA DeepSeek).
- **`/hackaton/api/reportes/[id]`**: `GET` y `PATCH` para actualización de estados institucionales C.R.A.
- **`/hackaton/api/eventos`**: Server-Sent Events (SSE) para difusión en tiempo real de alertas y cambios de estado.
- **`/hackaton/api/exportar/geojson`** y **`/hackaton/api/exportar/csv`**: Descarga de expedientes y capas para QGIS / ArcGIS de la C.R.A.

---

## 4. RED DE TELEMETRÍA IOT (SENSORES SIMULADOS)
El sistema incluye 9 estaciones telemétricas distribuidas geográficamente:
1. `VM-IOT-01`: Bocas de Ceniza – Tajamar Occidental (Mallorquín)
2. `VM-IOT-02`: Ecoparque Mallorquín – Caño de la Ahuyama
3. `VM-IOT-03`: Ciénaga Central – Bosque de Mangle Rojo
4. `VM-IOT-04`: Balboa – Estuario del Muelle (Puerto Colombia)
5. `VM-IOT-05`: Puerto Velero – Laguna de Conexión Marina
6. `VM-IOT-06`: Ensenada Palmarito – Mangle Seco (Tubará)
7. `VM-IOT-07`: Boca de Caño Chiquito (Juan de Acosta)
8. `VM-IOT-08`: Ciénaga del Totumo – Sector Isla los Cocos
9. `VM-IOT-09`: Salina de Galerazamba – Mangle Negro Hipersalino

### Parámetros Medidos Obligatorios:
1. **Salinidad** (`salinidad_ppt`): Rango estuarino 15–38 ppt.
2. **Temperatura de Agua** (`temperatura_agua_c`): Rango óptimo 26–32 °C.
3. **pH** (`ph`): Rango ecológico 7.0–8.3.
4. **Conductividad Eléctrica** (`conductividad_ms_cm`): Rango 25–55 mS/cm.
5. **Sólidos Totales Disueltos** (`solidos_totales_disueltos_ppm` / TDS): Rango 15.000–35.000 ppm.

---

## 5. REGLAS GLOBALES Y MANUAL DE MARCA

1. **REGLA DE CERO EMOJIS (`user_global`):**
   - **Queda estrictamente prohibido el uso de emojis** en cualquier parte de la interfaz de usuario y código fuente.
   - Siempre se deben usar iconos vectoriales de `lucide-react` (ej. `ShieldCheck`, `Droplets`, `Camera`, `MapPin`, `Waves`, `Thermometer`, `Activity`, `Radio`, etc.).

2. **Manual de Marca "Vigía Manglar":**
   - Nombre oficial: **Vigía Manglar** (dos palabras, con tilde).
   - Tipografía: Sora (titulares), Atkinson Hyperlegible (lectura y accesibilidad), JetBrains Mono (datos técnicos y coordenadas).
   - Colores:
     - `mangle-negro` (`#10293a` / `#16382c`)
     - `cienaga` / `acento` (`#167a72` / `#3da57a` / `#3ccbbe`)
     - `sol-caribe` (`#f2b84b`)
     - `mangle-rojo` (`#d9534a` / `#b8382f`)
   - Logos oficiales disponibles en `/public/brand/logos/`:
     - `vigia-simbolo.svg`
     - `vigia-logo-oscuro.svg`
     - `vigia-logo-claro.svg`
     - `vigia-simbolo-blanco.svg`
     - `favicon.svg`

---

## 6. COMANDOS OPERATIVOS FRECUENTES

```bash
# Conectar al VPS
ssh -p 54321 almalinux@167.114.144.57

# Directorio del proyecto
cd /home/almalinux/hackaton

# Compilar Next.js en producción
npx next build

# Reiniciar el proceso PM2
pm2 restart hackaton

# Ver logs en vivo
pm2 logs hackaton

# Probar estado de salud
curl -s http://127.0.0.1:3105/hackaton/api/salud
curl -s https://gemini50.com/hackaton/api/salud
```
