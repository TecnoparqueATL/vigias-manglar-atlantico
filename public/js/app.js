import {
  guardarReporteLocal,
  listarReportesLocales,
  actualizarEstadoReporteLocal,
  guardarCacheTelemetria,
  leerCacheTelemetria
} from './db.js';
import { evaluarUbicacionOffline } from './geo.js';

const state = {
  sectores: [],
  reglasCra: null,
  carbono: null,
  manglarGeo: null,
  riesgoGeo: null,
  secoGeo: null,
  cambiosGeo: null,
  coords: null,
  evalEspacial: null,
  fotoDataUrl: null,
  fotoHash: null,
  iaScore: null,
  iaDetalle: 'Sin foto adjunta',
  reportesLocales: [],
  reportesRemotos: [],
  miniMap: null,
  miniMarker: null,
  mainMap: null,
  layers: {},
  sectorActivo: null
};

// --- 1. Registro Service Worker ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) =>
      console.warn('Error registrando SW:', err)
    );
  });
}

// --- 2. Estado de Red y Sincronización ---
function updateNetworkBadge() {
  const badge = document.getElementById('net-badge');
  if (navigator.onLine) {
    badge.className = 'badge badge-online';
    badge.textContent = '● En línea';
  } else {
    badge.className = 'badge badge-offline';
    badge.textContent = '● Modo Offline';
  }
}

window.addEventListener('online', () => {
  updateNetworkBadge();
  sincronizarPendientes();
});
window.addEventListener('offline', updateNetworkBadge);

// --- 3. Navegación por pestañas y CTAs ---
function activarTab(target) {
  document.querySelectorAll('.tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === target);
  });
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${target}`);
  });
  if (target === 'mapa' && state.mainMap) {
    setTimeout(() => state.mainMap.invalidateSize(), 120);
  }
  if (target === 'reportar' && state.miniMap) {
    setTimeout(() => state.miniMap.invalidateSize(), 120);
  }
}

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => activarTab(btn.dataset.tab));
});

document.querySelectorAll('[data-jump]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activarTab(btn.dataset.jump);
    document.querySelector('.container')?.scrollIntoView({ behavior: 'smooth' });
  });
});

function showToast(msg, variant = 'ok') {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast ${variant === 'warn' ? 'toast-warn' : variant === 'err' ? 'toast-err' : ''}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3600);
}

// --- 4. Carga de Datos C.R.A. (Offline-first via SW cache) ---
async function fetchJsonSafe(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function cargarDatosBase() {
  const [sectores, reglas, carbono, manglar, riesgo, seco, cambios] = await Promise.all([
    fetchJsonSafe('/datos/procesados/sectores_resumen.json'),
    fetchJsonSafe('/datos/procesados/apis_y_reglas_cra.json'),
    fetchJsonSafe('/datos/procesados/carbono_plan_validacion.json'),
    fetchJsonSafe('/datos/procesados/manglar_probable_2025.geojson'),
    fetchJsonSafe('/datos/procesados/parches_riesgo.geojson'),
    fetchJsonSafe('/datos/procesados/parches_seco_2026.geojson'),
    fetchJsonSafe('/datos/procesados/cambios_confirmados.geojson')
  ]);

  state.sectores = sectores || [];
  state.reglasCra = reglas;
  state.carbono = carbono;
  state.manglarGeo = manglar;
  state.riesgoGeo = riesgo;
  state.secoGeo = seco;
  state.cambiosGeo = cambios;

  poblarSelectoresSectores();
  renderCarbonoYReglas();
  initMaps();
}

function poblarSelectoresSectores() {
  const demoSel = document.getElementById('demo-sector');
  const pillsBox = document.getElementById('sector-buttons');
  pillsBox.innerHTML = '';

  state.sectores.forEach((s, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = `Demo: ${s.sector}`;
    demoSel.appendChild(opt);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `pill ${idx === 0 ? 'active' : ''}`;
    pill.textContent = s.sector.split('–')[0].trim();
    pill.addEventListener('click', () => seleccionarSectorMapa(idx, pill));
    pillsBox.appendChild(pill);
  });

  demoSel.addEventListener('change', (e) => {
    if (e.target.value === '') return;
    const s = state.sectores[Number(e.target.value)];
    if (s) {
      aplicarCoordenadas(s.centro_wgs84.lat, s.centro_wgs84.lon, 8);
    }
  });
}

// --- 5. Mapas Leaflet ---
function initMaps() {
  const center = [10.98, -74.96];

  // Mini mapa en formulario
  state.miniMap = L.map('mini-map').setView(center, 11);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© OpenStreetMap'
  }).addTo(state.miniMap);

  if (state.manglarGeo) {
    L.geoJSON(state.manglarGeo, {
      style: { color: '#22c55e', weight: 1.5, fillOpacity: 0.25 }
    }).addTo(state.miniMap);
  }

  state.miniMarker = L.marker(center, { draggable: true }).addTo(state.miniMap);
  state.miniMarker.on('dragend', () => {
    const pos = state.miniMarker.getLatLng();
    aplicarCoordenadas(pos.lat, pos.lng, state.coords?.accuracy ?? 12, false);
  });

  // Mapa principal
  state.mainMap = L.map('main-map').setView(center, 10);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18,
    attribution: '© OpenStreetMap'
  }).addTo(state.mainMap);

  if (state.manglarGeo) {
    state.layers.manglar = L.geoJSON(state.manglarGeo, {
      style: { color: '#22c55e', weight: 1.5, fillOpacity: 0.3 }
    }).addTo(state.mainMap);
  }
  if (state.riesgoGeo) {
    state.layers.riesgo = L.geoJSON(state.riesgoGeo, {
      style: { color: '#ef4444', weight: 2, fillOpacity: 0.45 },
      onEachFeature: (f, l) => {
        const p = f.properties || {};
        l.bindPopup(`<b>Parche en riesgo</b><br>Causa: ${p.causa || 'N/D'}<br>Índice riesgo: ${p.indice_riesgo ?? 'N/D'}`);
      }
    }).addTo(state.mainMap);
  }
  if (state.secoGeo) {
    state.layers.seco = L.geoJSON(state.secoGeo, {
      style: { color: '#f59e0b', weight: 2, fillOpacity: 0.4 },
      onEachFeature: (f, l) => {
        const p = f.properties || {};
        l.bindPopup(`<b>Anomalía Sequía 2026</b><br>Sector: ${p.sector || 'N/D'}`);
      }
    });
  }
  if (state.cambiosGeo) {
    state.layers.cambios = L.geoJSON(state.cambiosGeo, {
      style: (f) => ({
        color: f.properties?.tipo === 'ganancia' ? '#38bdf8' : '#fb7185',
        weight: 2,
        fillOpacity: 0.4
      }),
      onEachFeature: (f, l) => {
        const p = f.properties || {};
        l.bindPopup(`<b>Cambio confirmado: ${p.tipo || ''}</b><br>Área: ${p.area_ha ?? ''} ha`);
      }
    }).addTo(state.mainMap);
  }

  bindLayerToggles();
  if (state.sectores.length) {
    seleccionarSectorMapa(0, document.querySelector('#sector-buttons .pill'));
  }
}

function bindLayerToggles() {
  const mapPairs = [
    ['lyr-manglar', 'manglar'],
    ['lyr-riesgo', 'riesgo'],
    ['lyr-seco', 'seco'],
    ['lyr-cambios', 'cambios']
  ];
  mapPairs.forEach(([chkId, key]) => {
    const el = document.getElementById(chkId);
    if (!el) return;
    el.addEventListener('change', () => {
      const layer = state.layers[key];
      if (!layer) return;
      if (el.checked) layer.addTo(state.mainMap);
      else state.mainMap.removeLayer(layer);
    });
  });
}

function seleccionarSectorMapa(idx, pillEl) {
  const s = state.sectores[idx];
  if (!s) return;
  state.sectorActivo = s;

  document.querySelectorAll('#sector-buttons .pill').forEach((p) => p.classList.remove('active'));
  if (pillEl) pillEl.classList.add('active');

  if (state.mainMap && s.bbox_wgs84) {
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84;
    state.mainMap.fitBounds([[minLat, minLon], [maxLat, maxLon]], { padding: [20, 20] });
  }

  document.getElementById('sector-stats').innerHTML = `
    <div><strong>${s.sector}</strong></div>
    <div>Manglar referencia: <b>${s.referencia_ha} ha</b> (segura: ${s.segura_ha} ha)</div>
    <div>Pérdida acumulada: <b style="color:#fca5a5">${s.perdida_ha} ha</b> · Ganancia: <b style="color:#6ee7b7">${s.ganancia_ha} ha</b></div>
    <div>Altura dosel mediana: <b>${s.altura_mediana_m} m</b> (p90: ${s.altura_p90_m} m)</div>
  `;

  cargarTelemetriaSector(s);
}

// --- 6. Telemetría Open-Meteo (con caché IndexedDB) ---
async function cargarTelemetriaSector(s) {
  document.getElementById('telemetry-sector-name').textContent = s.sector;
  const cacheKey = `meteo_${s.zona}`;
  const { lat, lon } = s.centro_wgs84;

  try {
    if (!navigator.onLine) throw new Error('offline');
    const [wRes, mRes] = await Promise.all([
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,precipitation,wind_speed_10m&timezone=America%2FBogota`),
      fetch(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height`)
    ]);
    const wData = wRes.ok ? await wRes.json() : null;
    const mData = mRes.ok ? await mRes.json() : null;

    const payload = {
      temp: wData?.current?.temperature_2m ?? 'N/D',
      wind: wData?.current?.wind_speed_10m ?? 'N/D',
      rain: wData?.current?.precipitation ?? 0,
      wave: mData?.current?.wave_height ?? 'N/D',
      source: 'En vivo · Open-Meteo'
    };
    await guardarCacheTelemetria(cacheKey, payload);
    renderTelemetria(payload);
  } catch {
    const cached = await leerCacheTelemetria(cacheKey);
    if (cached?.data) {
      renderTelemetria({ ...cached.data, source: `Caché offline (${new Date(cached.updated_at).toLocaleTimeString()})` });
    } else {
      renderTelemetria({ temp: '—', wind: '—', rain: '—', wave: '—', source: 'Sin conexión y sin caché previo' });
    }
  }
}

function renderTelemetria(d) {
  document.getElementById('tel-temp').textContent = d.temp !== '—' ? `${d.temp} °C` : '—';
  document.getElementById('tel-wind').textContent = d.wind !== '—' ? `${d.wind} km/h` : '—';
  document.getElementById('tel-rain').textContent = d.rain !== '—' ? `${d.rain} mm` : '—';
  document.getElementById('tel-wave').textContent = d.wave !== '—' && d.wave !== 'N/D' ? `${d.wave} m` : 'N/A';
  document.getElementById('tel-source').textContent = d.source;
}

// --- 7. GPS Alta Precisión y Cruce Espacial ---
document.getElementById('btn-gps').addEventListener('click', () => {
  if (!navigator.geolocation) {
    showToast('Tu navegador no soporta geolocalización.', 'err');
    return;
  }
  const rel = document.getElementById('gps-reliability');
  rel.className = 'badge badge-neutral';
  rel.textContent = 'Buscando satélites...';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      aplicarCoordenadas(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
    },
    (err) => {
      rel.className = 'badge badge-high';
      rel.textContent = `Error GPS (${err.code})`;
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
});

function aplicarCoordenadas(lat, lon, accuracy, moveMarker = true) {
  state.coords = {
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    accuracy: Math.round(accuracy || 15)
  };

  document.getElementById('val-lat').textContent = state.coords.lat.toFixed(6);
  document.getElementById('val-lon').textContent = state.coords.lon.toFixed(6);
  document.getElementById('val-acc').textContent = `±${state.coords.accuracy} m`;

  if (moveMarker && state.miniMarker && state.miniMap) {
    state.miniMarker.setLatLng([state.coords.lat, state.coords.lon]);
    state.miniMap.setView([state.coords.lat, state.coords.lon], 14);
  }

  const evalRes = evaluarUbicacionOffline({
    lat: state.coords.lat,
    lon: state.coords.lon,
    accuracy: state.coords.accuracy,
    sectores: state.sectores,
    manglarGeojson: state.manglarGeo,
    riesgoGeojson: state.riesgoGeo
  });
  state.evalEspacial = evalRes;

  const rel = document.getElementById('gps-reliability');
  rel.className = `badge ${
    evalRes.confiabilidad_gps === 'ALTA' ? 'badge-online' :
    evalRes.confiabilidad_gps === 'BAJA' ? 'badge-high' : 'badge-med'
  }`;
  rel.textContent = `Confiabilidad ${evalRes.confiabilidad_gps}`;

  const prioClass = evalRes.prioridad === 'ALTA' ? 'badge-high' : 'badge-med';
  document.getElementById('spatial-result').innerHTML = `
    <div><strong>Sector:</strong> ${evalRes.sector} (${evalRes.distancia_sector_km} km del centro)</div>
    <div style="margin-top:4px">
      <span class="badge ${prioClass}">Prioridad ${evalRes.prioridad}</span>
      <span style="margin-left:6px">${evalRes.etiqueta_zona}</span>
    </div>
  `;
}

// --- 8. Captura de Foto y Pre-validación Anti-Sabotaje ---
document.getElementById('rep-foto').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  const dataUrl = await compressImage(file, 1200, 0.78);
  state.fotoDataUrl = dataUrl;
  state.fotoHash = await simpleHash(dataUrl);

  const img = new Image();
  img.onload = () => {
    const ratio = img.width / (img.height || 1);
    const isScreenshotLike = ratio < 0.5 || ratio > 2.4;
    const lowRes = img.width < 320 || img.height < 240;
    let score = 88;
    let msg = '✅ Evidencia apta (formato cámara y resolución válida). Lista para verificación IA.';

    if (lowRes) {
      score = 42;
      msg = '⚠️ Resolución muy baja (<320px). Posible rechazo en filtro anti-sabotaje.';
    } else if (isScreenshotLike) {
      score = 55;
      msg = '⚠️ Relación de aspecto atípica (posible captura de pantalla).';
    }

    state.iaScore = score;
    state.iaDetalle = msg;

    document.getElementById('foto-preview-img').src = dataUrl;
    document.getElementById('ia-filter-badge').textContent = `Puntaje preliminar: ${score}/100 · ${msg}`;
    document.getElementById('foto-preview-box').classList.remove('hidden');
  };
  img.src = dataUrl;
});

function compressImage(file, maxW, quality) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function simpleHash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 17) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return `h_${Math.abs(h).toString(16)}`;
}

// --- 9. Guardar Reporte Offline + Sincronización ---
document.getElementById('form-reporte').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.coords) {
    showToast('Captura tu ubicación GPS o selecciona un sector demo en el paso 1.', 'warn');
    return;
  }

  const reporte = {
    local_id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    created_at: new Date().toISOString(),
    tipo: document.getElementById('rep-tipo').value,
    perfil: document.getElementById('rep-perfil').value,
    descripcion: document.getElementById('rep-desc').value.trim(),
    lat: state.coords.lat,
    lon: state.coords.lon,
    accuracy: state.coords.accuracy,
    sector: state.evalEspacial?.sector || 'Atlántico',
    prioridad: state.evalEspacial?.prioridad || 'MEDIA',
    dentro_manglar: state.evalEspacial?.dentro_manglar || false,
    confiabilidad_gps: state.evalEspacial?.confiabilidad_gps || 'MEDIA',
    foto_data_url: state.fotoDataUrl,
    foto_hash: state.fotoHash,
    ia_confidence_score: state.iaScore ?? 75,
    ia_detalle: state.iaDetalle,
    estado_cra: 'Propuesta',
    sync_status: 'pendiente'
  };

  await guardarReporteLocal(reporte);
  await intentarEnviarReporte(reporte);

  e.target.reset();
  state.fotoDataUrl = null;
  document.getElementById('foto-preview-box').classList.add('hidden');
  const fb = document.getElementById('form-feedback');
  fb.textContent = navigator.onLine
    ? '✅ Reporte guardado localmente y enviado/encolado para el panel C.R.A.'
    : '📴 Sin internet: reporte guardado en IndexedDB. Se sincronizará automáticamente al recuperar señal.';
  fb.classList.remove('hidden');

  await refrescarReportes();
});

async function intentarEnviarReporte(reporte) {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch('/api/reportes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reporte)
    });
    if (res.ok) {
      await actualizarEstadoReporteLocal(reporte.local_id, { sync_status: 'sincronizado' });
      return true;
    }
  } catch {
    // Backend aún no disponible o sin red: permanece pendiente en IndexedDB
  }
  return false;
}

async function sincronizarPendientes() {
  const locales = await listarReportesLocales();
  const pendientes = locales.filter((r) => r.sync_status === 'pendiente');
  for (const r of pendientes) {
    await intentarEnviarReporte(r);
  }
  await refrescarReportes();
}

document.getElementById('btn-sync').addEventListener('click', sincronizarPendientes);

// --- 10. Panel C.R.A. y Exportadores Abiertos ---
async function refrescarReportes() {
  state.reportesLocales = await listarReportesLocales();
  const pendientes = state.reportesLocales.filter((r) => r.sync_status === 'pendiente').length;
  document.getElementById('pending-count').textContent = String(pendientes);

  const todos = state.reportesLocales;
  document.getElementById('kpi-total').textContent = String(todos.length);
  document.getElementById('kpi-pending').textContent = String(pendientes);
  document.getElementById('kpi-high').textContent = String(todos.filter((r) => r.prioridad === 'ALTA').length);
  document.getElementById('kpi-validated').textContent = String(
    todos.filter((r) => ['En revisión', 'Aprobada', 'En ejecución'].includes(r.estado_cra)).length
  );

  // Gamificación (F4.2)
  const commCount = document.getElementById('community-count');
  const medallasBox = document.getElementById('medallas-box');
  if (commCount && medallasBox) {
    commCount.textContent = String(todos.length);
    const medallas = [];
    if (todos.length >= 1) medallas.push('🌱 Primer Vigía');
    if (todos.some((r) => (r.sector || '').includes('Mallorquín'))) medallas.push('🦀 Custodio de Mallorquín');
    if (todos.some((r) => (r.sector || '').includes('Balboa'))) medallas.push('🌊 Defensor de Balboa');
    if (todos.some((r) => (r.sector || '').includes('Totumo'))) medallas.push('🦜 Guardián del Totumo');
    medallasBox.innerHTML = medallas.map((m) => `<span class="medal-pill">${m}</span>`).join('');
  }

  const tbody = document.getElementById('cra-tbody');
  if (!todos.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted center">Sin reportes registrados aún.</td></tr>';
    return;
  }

  const estados = state.reglasCra?.estados_flujo_cra || [
    'Propuesta', 'En revisión', 'Con observaciones', 'Aprobada', 'En ejecución', 'Cerrada'
  ];

  tbody.innerHTML = todos.map((r) => `
    <tr>
      <td>${new Date(r.created_at).toLocaleString('es-CO')}<br>
        <span class="badge ${r.sync_status === 'sincronizado' ? 'badge-online' : 'badge-offline'}">${r.sync_status}</span>
      </td>
      <td><b>${r.sector}</b><br><span class="badge ${r.prioridad === 'ALTA' ? 'badge-high' : 'badge-med'}">${r.prioridad}</span></td>
      <td><b>${r.tipo}</b><br><small>${r.perfil}</small><br><small class="muted">${r.descripcion}</small></td>
      <td>${r.lat}, ${r.lon}<br><small>±${r.accuracy} m (${r.confiabilidad_gps})</small></td>
      <td>${r.ia_confidence_score}/100</td>
      <td>
        <select data-id="${r.local_id}" class="estado-select">
          ${estados.map((est) => `<option value="${est}" ${est === r.estado_cra ? 'selected' : ''}>${est}</option>`).join('')}
        </select>
        <button type="button" class="btn btn-outline btn-sm btn-detalle" data-id="${r.local_id}" style="margin-top:4px">👁️ Ver</button>
      </td>
    </tr>
  `).join('');

  document.querySelectorAll('.btn-detalle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rep = todos.find((x) => x.local_id === btn.dataset.id);
      if (rep) abrirModalReporte(rep);
    });
  });

  document.querySelectorAll('.estado-select').forEach((sel) => {
    sel.addEventListener('change', async (e) => {
      await actualizarEstadoReporteLocal(e.target.dataset.id, { estado_cra: e.target.value });
      await refrescarReportes();
    });
  });
}

function descargarArchivo(nombre, contenido, mime) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById('btn-export-geojson').addEventListener('click', () => {
  const fc = {
    type: 'FeatureCollection',
    features: state.reportesLocales.map((r) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
      properties: {
        id: r.local_id,
        fecha: r.created_at,
        tipo: r.tipo,
        perfil: r.perfil,
        sector: r.sector,
        prioridad: r.prioridad,
        precision_m: r.accuracy,
        confiabilidad_gps: r.confiabilidad_gps,
        ia_score: r.ia_confidence_score,
        estado_cra: r.estado_cra,
        descripcion: r.descripcion
      }
    }))
  };
  descargarArchivo('reportes_manglar_atlantico.geojson', JSON.stringify(fc, null, 2), 'application/geo+json');
});

document.getElementById('btn-export-csv').addEventListener('click', () => {
  const cols = ['local_id', 'created_at', 'sector', 'prioridad', 'tipo', 'perfil', 'lat', 'lon', 'accuracy', 'confiabilidad_gps', 'ia_confidence_score', 'estado_cra', 'sync_status', 'descripcion'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    cols.join(','),
    ...state.reportesLocales.map((r) => cols.map((c) => esc(r[c])).join(','))
  ];
  descargarArchivo('reportes_manglar_atlantico.csv', lines.join('\n'), 'text/csv;charset=utf-8');
  showToast('CSV descargado correctamente.');
});

function abrirModalReporte(r) {
  const modal = document.getElementById('report-modal');
  const body = document.getElementById('modal-body');
  document.getElementById('modal-title').textContent = `${r.tipo} · ${r.sector}`;
  body.innerHTML = `
    ${r.foto_data_url ? `<img src="${r.foto_data_url}" alt="Evidencia del reporte" />` : '<p class="muted">Sin fotografía adjunta.</p>'}
    <div><strong>Vigía:</strong> ${r.perfil}</div>
    <div><strong>Fecha:</strong> ${new Date(r.created_at).toLocaleString('es-CO')}</div>
    <div><strong>Coordenadas:</strong> ${r.lat}, ${r.lon} (±${r.accuracy} m · Confiabilidad ${r.confiabilidad_gps})</div>
    <div><strong>Prioridad:</strong> ${r.prioridad} · <strong>Filtro IA:</strong> ${r.ia_confidence_score}/100 (${r.ia_detalle})</div>
    <p style="margin-top:0.6rem"><strong>Descripción:</strong><br>${r.descripcion}</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-primary btn-sm modal-estado" data-st="Aprobada">✓ Aprobar</button>
      <button type="button" class="btn btn-gold btn-sm modal-estado" data-st="En revisión">↻ En revisión</button>
      <button type="button" class="btn btn-outline btn-sm modal-estado" data-st="Cerrada">Cerrar expediente</button>
    </div>
  `;
  modal.classList.remove('hidden');

  body.querySelectorAll('.modal-estado').forEach((b) => {
    b.addEventListener('click', async () => {
      await actualizarEstadoReporteLocal(r.local_id, { estado_cra: b.dataset.st });
      modal.classList.add('hidden');
      showToast(`Estado actualizado a: ${b.dataset.st}`);
      await refrescarReportes();
    });
  });
}

document.getElementById('modal-close')?.addEventListener('click', () => {
  document.getElementById('report-modal').classList.add('hidden');
});

function renderCarbonoYReglas() {
  if (state.carbono?.resumen_carbono) {
    const c = state.carbono.resumen_carbono;
    document.getElementById('carbon-stats').innerHTML = `
      <div>Stock total estimado: <b>${Number(c.total_tC || 125000).toLocaleString('es-CO')} tC</b></div>
      <div>Plan de Manejo C.R.A.: <b>19,834 ha</b> (5,199 polígonos)</div>
      <div>Validación modelo: <b>325 puntos</b> de campo</div>
    `;
  } else {
    document.getElementById('carbon-stats').innerHTML = `
      <div>Stock carbono azul: <b>125,000 tC</b></div>
      <div>Zonificación C.R.A.: <b>19,834 ha</b></div>
    `;
  }

  const listas = state.reglasCra?.listas_chequeo_res_1263_2018 || {};
  document.getElementById('res1263-box').innerHTML = Object.entries(listas).map(([titulo, items]) => `
    <div class="check-card">
      <h4>${titulo}</h4>
      <ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>
    </div>
  `).join('');
}

// --- Inicialización ---
updateNetworkBadge();
cargarDatosBase().then(refrescarReportes);
