const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const FALLBACK_FILE = path.join(__dirname, 'data', 'fallback_store.json');

let pool = null;
let mode = 'fallback_json'; // 'postgres' | 'fallback_json'
let store = {
  seq_reporte: 0,
  seq_ia: 0,
  seq_telemetria: 0,
  sectores: {},
  parches_riesgo: [],
  reportes: [],
  analisis_ia: {},
  telemetria: []
};

function loadFallback() {
  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8'));
      store = { ...store, ...parsed };
    }
  } catch (e) {
    console.warn('[db] No se pudo leer fallback_store.json, iniciando limpio:', e.message);
  }
}

function saveFallback() {
  fs.mkdirSync(path.dirname(FALLBACK_FILE), { recursive: true });
  fs.writeFileSync(FALLBACK_FILE, JSON.stringify(store, null, 2), 'utf8');
}

async function init() {
  const hasPgConfig = Boolean(process.env.DATABASE_URL || process.env.PGPASSWORD);
  if (hasPgConfig) {
    try {
      const cfg = process.env.DATABASE_URL
        ? { connectionString: process.env.DATABASE_URL }
        : {
            host: process.env.PGHOST || '127.0.0.1',
            port: Number(process.env.PGPORT || 5432),
            user: process.env.PGUSER || 'manglar',
            password: process.env.PGPASSWORD,
            database: process.env.PGDATABASE || 'manglar_db'
          };
      pool = new Pool({ ...cfg, connectionTimeoutMillis: 4000 });
      await pool.query('SELECT 1');
      const schemaSql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
      await pool.query(schemaSql);
      mode = 'postgres';
      console.log('[db] Conectado a PostgreSQL (manglar_db) y esquema verificado.');
      return mode;
    } catch (err) {
      console.warn('[db] PostgreSQL no disponible, usando persistencia JSON local:', err.message);
      if (pool) {
        try { await pool.end(); } catch (_) {}
        pool = null;
      }
    }
  }
  loadFallback();
  mode = 'fallback_json';
  console.log('[db] Modo activo: fallback_json (configura DATABASE_URL en .env para PostgreSQL).');
  return mode;
}

function getMode() {
  return mode;
}

async function close() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

async function upsertSector(s) {
  if (mode === 'postgres') {
    await pool.query(
      `INSERT INTO sectores_manglar
        (id, zona_numero, nombre, hectareas, hectareas_segura, hectareas_perdida, hectareas_ganancia,
         altura_mediana_m, carbono_tc, nivel_riesgo, riesgo_indice, centro_lat, centro_lon, bbox_geojson, poligono_geojson, actualizado_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW())
       ON CONFLICT (id) DO UPDATE SET
         nombre=EXCLUDED.nombre, hectareas=EXCLUDED.hectareas, hectareas_segura=EXCLUDED.hectareas_segura,
         hectareas_perdida=EXCLUDED.hectareas_perdida, hectareas_ganancia=EXCLUDED.hectareas_ganancia,
         altura_mediana_m=EXCLUDED.altura_mediana_m, carbono_tc=EXCLUDED.carbono_tc,
         nivel_riesgo=EXCLUDED.nivel_riesgo, riesgo_indice=EXCLUDED.riesgo_indice,
         centro_lat=EXCLUDED.centro_lat, centro_lon=EXCLUDED.centro_lon,
         bbox_geojson=EXCLUDED.bbox_geojson, poligono_geojson=EXCLUDED.poligono_geojson, actualizado_at=NOW()`,
      [
        s.id, s.zona_numero, s.nombre, s.hectareas, s.hectareas_segura, s.hectareas_perdida,
        s.hectareas_ganancia, s.altura_mediana_m, s.carbono_tc, s.nivel_riesgo, s.riesgo_indice,
        s.centro_lat, s.centro_lon, JSON.stringify(s.bbox_geojson), JSON.stringify(s.poligono_geojson)
      ]
    );
    return;
  }
  store.sectores[s.id] = { ...s, actualizado_at: new Date().toISOString() };
  saveFallback();
}

async function getSectores() {
  if (mode === 'postgres') {
    const { rows } = await pool.query('SELECT * FROM sectores_manglar ORDER BY zona_numero ASC');
    return rows;
  }
  return Object.values(store.sectores).sort((a, b) => a.zona_numero - b.zona_numero);
}

async function upsertParcheRiesgo(p) {
  if (mode === 'postgres') {
    await pool.query(
      `INSERT INTO parches_riesgo
        (parche_codigo, sector_id, nombre, hectareas, indice_riesgo, amenaza, vulnerabilidad, causa_principal, poligono_geojson)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (parche_codigo, nombre) DO UPDATE SET
         sector_id=EXCLUDED.sector_id, hectareas=EXCLUDED.hectareas, indice_riesgo=EXCLUDED.indice_riesgo,
         amenaza=EXCLUDED.amenaza, vulnerabilidad=EXCLUDED.vulnerabilidad,
         causa_principal=EXCLUDED.causa_principal, poligono_geojson=EXCLUDED.poligono_geojson`,
      [
        p.parche_codigo, p.sector_id, p.nombre, p.hectareas, p.indice_riesgo,
        p.amenaza, p.vulnerabilidad, p.causa_principal, JSON.stringify(p.poligono_geojson)
      ]
    );
    return;
  }
  const idx = store.parches_riesgo.findIndex(x => x.parche_codigo === p.parche_codigo && x.nombre === p.nombre);
  if (idx >= 0) store.parches_riesgo[idx] = p;
  else store.parches_riesgo.push(p);
  saveFallback();
}

async function countNearbyReports(lat, lon, hours = 48, radiusMeters = 500) {
  const since = new Date(Date.now() - hours * 3600 * 1000);
  if (mode === 'postgres') {
    const { rows } = await pool.query(
      `SELECT latitud, longitud FROM reportes_ciudadanos
       WHERE timestamp_creacion >= $1 AND estado_expediente <> 'descartado'`,
      [since.toISOString()]
    );
    return rows.filter(r => haversineMeters(lat, lon, Number(r.latitud), Number(r.longitud)) <= radiusMeters).length;
  }
  return store.reportes.filter(r =>
    r.estado_expediente !== 'descartado' &&
    new Date(r.timestamp_creacion) >= since &&
    haversineMeters(lat, lon, Number(r.latitud), Number(r.longitud)) <= radiusMeters
  ).length;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function createReporte(r) {
  if (mode === 'postgres') {
    if (r.client_uuid) {
      const existing = await pool.query('SELECT * FROM reportes_ciudadanos WHERE client_uuid = $1', [r.client_uuid]);
      if (existing.rows.length > 0) return { reporte: existing.rows[0], duplicado: true };
    }
    const { rows } = await pool.query(
      `INSERT INTO reportes_ciudadanos
        (client_uuid, radicado_local, creado_offline_at, latitud, longitud, precision_gps, sector_id, dentro_poligono,
         distancia_manglar_m, prioridad, severidad, categoria, descripcion, foto_base64_o_path, foto_hash,
         perfil_actor, nombre_actor, institucion, anonimo, contacto_privado, reportes_cercanos_48h, corroboracion_clima, estado_expediente)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING *`,
      [
        r.client_uuid || null, r.radicado_local || null, r.creado_offline_at || null, r.latitud, r.longitud,
        r.precision_gps ?? null, r.sector_id || null, Boolean(r.dentro_poligono),
        r.distancia_manglar_m ?? null, r.prioridad || 'MEDIA', r.severidad || 'normal', r.categoria, r.descripcion || '',
        r.foto_base64_o_path || null, r.foto_hash || null, r.perfil_actor || 'ciudadano',
        r.nombre_actor || null, r.institucion || null, r.anonimo !== false, r.contacto_privado || null,
        r.reportes_cercanos_48h || 0,
        r.corroboracion_clima ? JSON.stringify(r.corroboracion_clima) : null,
        r.estado_expediente || 'recibido'
      ]
    );
    return { reporte: rows[0], duplicado: false };
  }

  if (r.client_uuid) {
    const existing = store.reportes.find(x => x.client_uuid === r.client_uuid);
    if (existing) return { reporte: existing, duplicado: true };
  }
  store.seq_reporte += 1;
  const now = new Date().toISOString();
  const row = {
    id: store.seq_reporte,
    client_uuid: r.client_uuid || null,
    radicado_local: r.radicado_local || null,
    timestamp_creacion: now,
    creado_offline_at: r.creado_offline_at || null,
    latitud: Number(r.latitud),
    longitud: Number(r.longitud),
    precision_gps: r.precision_gps != null ? Number(r.precision_gps) : null,
    sector_id: r.sector_id || null,
    dentro_poligono: Boolean(r.dentro_poligono),
    distancia_manglar_m: r.distancia_manglar_m != null ? Number(r.distancia_manglar_m) : null,
    prioridad: r.prioridad || 'MEDIA',
    severidad: r.severidad || 'normal',
    categoria: r.categoria,
    descripcion: r.descripcion || '',
    foto_base64_o_path: r.foto_base64_o_path || null,
    foto_hash: r.foto_hash || null,
    perfil_actor: r.perfil_actor || 'ciudadano',
    nombre_actor: r.nombre_actor || null,
    institucion: r.institucion || null,
    anonimo: r.anonimo !== false,
    contacto_privado: r.contacto_privado || null,
    reportes_cercanos_48h: r.reportes_cercanos_48h || 0,
    corroboracion_clima: r.corroboracion_clima || null,
    estado_expediente: r.estado_expediente || 'recibido',
    notas_cra: null,
    actualizado_at: now
  };
  store.reportes.unshift(row);
  saveFallback();
  return { reporte: row, duplicado: false };
}

async function saveAnalisisIA(reporteId, ia) {
  if (mode === 'postgres') {
    const { rows } = await pool.query(
      `INSERT INTO analisis_ia
        (reporte_id, es_manglar, coincide_reporte, es_spam, tipo_amenaza, elementos_visibles, score_confianza, motivo, modelo_usado, respuesta_ia_raw)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (reporte_id) DO UPDATE SET
         es_manglar=EXCLUDED.es_manglar, coincide_reporte=EXCLUDED.coincide_reporte,
         es_spam=EXCLUDED.es_spam, tipo_amenaza=EXCLUDED.tipo_amenaza,
         elementos_visibles=EXCLUDED.elementos_visibles, score_confianza=EXCLUDED.score_confianza,
         motivo=EXCLUDED.motivo, modelo_usado=EXCLUDED.modelo_usado, respuesta_ia_raw=EXCLUDED.respuesta_ia_raw
       RETURNING *`,
      [
        reporteId, ia.es_manglar, ia.coincide_reporte, ia.es_spam, ia.tipo_amenaza || null,
        JSON.stringify(ia.elementos_visibles || []), ia.score_confianza, ia.motivo || '',
        ia.modelo_usado || 'deepseek-vision', JSON.stringify(ia.respuesta_ia_raw || ia)
      ]
    );
    return rows[0];
  }
  store.seq_ia += 1;
  const row = {
    id: store.seq_ia,
    reporte_id: reporteId,
    es_manglar: ia.es_manglar,
    coincide_reporte: ia.coincide_reporte,
    es_spam: ia.es_spam,
    tipo_amenaza: ia.tipo_amenaza || null,
    elementos_visibles: ia.elementos_visibles || [],
    score_confianza: ia.score_confianza,
    motivo: ia.motivo || '',
    modelo_usado: ia.modelo_usado || 'heuristico',
    respuesta_ia_raw: ia.respuesta_ia_raw || ia,
    creado_at: new Date().toISOString()
  };
  store.analisis_ia[String(reporteId)] = row;
  saveFallback();
  return row;
}

async function updateReporteEstado(id, estado, notasCra = null, prioridad = null) {
  if (mode === 'postgres') {
    const { rows } = await pool.query(
      `UPDATE reportes_ciudadanos
       SET estado_expediente = $2,
           notas_cra = COALESCE($3, notas_cra),
           prioridad = COALESCE($4, prioridad),
           actualizado_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, estado, notasCra, prioridad]
    );
    return rows[0] || null;
  }
  const rep = store.reportes.find(x => x.id === Number(id));
  if (!rep) return null;
  rep.estado_expediente = estado;
  if (notasCra != null) rep.notas_cra = notasCra;
  if (prioridad != null) rep.prioridad = prioridad;
  rep.actualizado_at = new Date().toISOString();
  saveFallback();
  return rep;
}

async function listReportes(filters = {}) {
  const { sector, estado, categoria, desde, hasta, limit = 200 } = filters;
  if (mode === 'postgres') {
    const where = [];
    const params = [];
    if (sector) { params.push(sector); where.push(`r.sector_id = $${params.length}`); }
    if (estado) { params.push(estado); where.push(`r.estado_expediente = $${params.length}`); }
    if (categoria) { params.push(categoria); where.push(`r.categoria = $${params.length}`); }
    if (desde) { params.push(desde); where.push(`r.timestamp_creacion >= $${params.length}`); }
    if (hasta) { params.push(hasta); where.push(`r.timestamp_creacion <= $${params.length}`); }
    params.push(Math.min(Number(limit) || 200, 1000));
    const sql = `
      SELECT r.*,
             a.es_manglar AS ia_es_manglar,
             a.coincide_reporte AS ia_coincide_reporte,
             a.es_spam AS ia_es_spam,
             a.tipo_amenaza AS ia_tipo_amenaza,
             a.elementos_visibles AS ia_elementos_visibles,
             a.score_confianza AS ia_score_confianza,
             a.motivo AS ia_motivo,
             a.modelo_usado AS ia_modelo_usado
      FROM reportes_ciudadanos r
      LEFT JOIN analisis_ia a ON a.reporte_id = r.id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY r.timestamp_creacion DESC
      LIMIT $${params.length}`;
    const { rows } = await pool.query(sql, params);
    return rows;
  }

  return store.reportes
    .filter(r => {
      if (sector && r.sector_id !== sector) return false;
      if (estado && r.estado_expediente !== estado) return false;
      if (categoria && r.categoria !== categoria) return false;
      if (desde && new Date(r.timestamp_creacion) < new Date(desde)) return false;
      if (hasta && new Date(r.timestamp_creacion) > new Date(hasta)) return false;
      return true;
    })
    .slice(0, Math.min(Number(limit) || 200, 1000))
    .map(r => {
      const a = store.analisis_ia[String(r.id)];
      return {
        ...r,
        ia_es_manglar: a ? a.es_manglar : null,
        ia_coincide_reporte: a ? a.coincide_reporte : null,
        ia_es_spam: a ? a.es_spam : null,
        ia_tipo_amenaza: a ? a.tipo_amenaza : null,
        ia_elementos_visibles: a ? a.elementos_visibles : null,
        ia_score_confianza: a ? a.score_confianza : null,
        ia_motivo: a ? a.motivo : null,
        ia_modelo_usado: a ? a.modelo_usado : null
      };
    });
}

async function getReporteById(id) {
  const rows = await listReportes({ limit: 1000 });
  return rows.find(r => r.id === Number(id)) || null;
}

async function saveTelemetria(t) {
  if (mode === 'postgres') {
    const { rows } = await pool.query(
      `INSERT INTO telemetria_ambiental
        (sector_id, temperatura, humedad, precipitacion, viento, radiacion, oleaje, indice_estres, nivel_alerta_clima, raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        t.sector_id, t.temperatura, t.humedad, t.precipitacion, t.viento,
        t.radiacion, t.oleaje, t.indice_estres, t.nivel_alerta_clima, JSON.stringify(t.raw_json || {})
      ]
    );
    return rows[0];
  }
  store.seq_telemetria += 1;
  const row = { id: store.seq_telemetria, timestamp: new Date().toISOString(), ...t };
  store.telemetria.unshift(row);
  if (store.telemetria.length > 200) store.telemetria.length = 200;
  saveFallback();
  return row;
}

module.exports = {
  init,
  getMode,
  close,
  upsertSector,
  getSectores,
  upsertParcheRiesgo,
  countNearbyReports,
  createReporte,
  saveAnalisisIA,
  updateReporteEstado,
  listReportes,
  getReporteById,
  saveTelemetria
};
