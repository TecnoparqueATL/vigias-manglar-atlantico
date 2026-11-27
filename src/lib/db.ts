import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

export type DbMode = 'postgres' | 'fallback_json';

export interface SectorManglar {
  id: string;
  zona_numero: number;
  nombre: string;
  hectareas: number;
  hectareas_segura: number;
  hectareas_perdida: number;
  hectareas_ganancia: number;
  altura_mediana_m: number | null;
  carbono_tc: number | null;
  nivel_riesgo: string;
  riesgo_indice: number | null;
  centro_lat: number;
  centro_lon: number;
  bbox_geojson: unknown;
  poligono_geojson: unknown;
  actualizado_at?: string;
}

export interface ParcheRiesgo {
  parche_codigo: number;
  sector_id: string;
  nombre: string;
  hectareas: number;
  indice_riesgo: number;
  amenaza: number;
  vulnerabilidad: number;
  causa_principal: string;
  poligono_geojson: unknown;
}

export interface ReporteInput {
  client_uuid?: string | null;
  radicado_local?: string | null;
  creado_offline_at?: string | null;
  latitud: number;
  longitud: number;
  precision_gps?: number | null;
  sector_id?: string | null;
  dentro_poligono: boolean;
  distancia_manglar_m?: number | null;
  prioridad?: string;
  severidad?: string;
  categoria: string;
  descripcion?: string;
  foto_base64_o_path?: string | null;
  foto_hash?: string | null;
  perfil_actor?: string;
  nombre_actor?: string | null;
  institucion?: string | null;
  anonimo?: boolean;
  contacto_privado?: string | null;
  reportes_cercanos_48h?: number;
  corroboracion_clima?: Record<string, unknown> | null;
  estado_expediente?: string;
  video_data_url?: string | null;
  fotos?: string[] | null;
  audio_transcript?: string | null;
}

export interface ReporteRecord extends ReporteInput {
  id: number;
  timestamp_creacion: string;
  notas_cra: string | null;
  actualizado_at: string;
  ia_es_manglar?: boolean | null;
  ia_coincide_reporte?: boolean | null;
  ia_es_spam?: boolean | null;
  ia_tipo_amenaza?: string | null;
  ia_elementos_visibles?: string[] | null;
  ia_score_confianza?: number | null;
  ia_motivo?: string | null;
  ia_modelo_usado?: string | null;
}

export interface AnalisisIAInput {
  es_manglar: boolean;
  coincide_reporte: boolean;
  es_spam: boolean;
  tipo_amenaza?: string | null;
  elementos_visibles?: string[];
  score_confianza: number;
  motivo: string;
  modelo_usado: string;
  respuesta_ia_raw?: unknown;
}

export interface TelemetriaInput {
  sector_id: string;
  temperatura: number | null;
  humedad: number | null;
  precipitacion: number | null;
  viento: number | null;
  radiacion: number | null;
  oleaje: number | null;
  indice_estres: number;
  nivel_alerta_clima: string;
  raw_json?: unknown;
}

interface FallbackStore {
  seq_reporte: number;
  seq_ia: number;
  seq_telemetria: number;
  sectores: Record<string, SectorManglar>;
  parches_riesgo: ParcheRiesgo[];
  reportes: ReporteRecord[];
  analisis_ia: Record<string, AnalisisIAInput & { id: number; reporte_id: number; creado_at: string }>;
  telemetria: Array<TelemetriaInput & { id: number; timestamp: string }>;
}

const FALLBACK_FILE = path.join(process.cwd(), 'data', 'fallback_store.json');

const ZONA_TO_SLUG: Record<number, string> = {
  1: 'mallorquin',
  2: 'puerto_colombia',
  3: 'tubara_juan_acosta',
  4: 'totumo_galerazamba',
};

interface DbGlobalState {
  pool: Pool | null;
  mode: DbMode;
  initialized: boolean;
  initPromise: Promise<DbMode> | null;
  store: FallbackStore;
}

const globalForDb = globalThis as unknown as { __manglarDb?: DbGlobalState };

function getState(): DbGlobalState {
  if (!globalForDb.__manglarDb) {
    globalForDb.__manglarDb = {
      pool: null,
      mode: 'fallback_json',
      initialized: false,
      initPromise: null,
      store: {
        seq_reporte: 0,
        seq_ia: 0,
        seq_telemetria: 0,
        sectores: {},
        parches_riesgo: [],
        reportes: [],
        analisis_ia: {},
        telemetria: [],
      },
    };
  }
  return globalForDb.__manglarDb;
}

function loadFallback(): void {
  const st = getState();
  try {
    if (fs.existsSync(FALLBACK_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FALLBACK_FILE, 'utf8')) as Partial<FallbackStore>;
      st.store = { ...st.store, ...parsed };
    }
  } catch {
    // iniciar store limpio si el archivo no existe o está corrupto
  }
}

function saveFallback(): void {
  const st = getState();
  fs.mkdirSync(path.dirname(FALLBACK_FILE), { recursive: true });
  fs.writeFileSync(FALLBACK_FILE, JSON.stringify(st.store, null, 2), 'utf8');
}

export function resolveDatosDir(): string | null {
  const candidates = [
    process.env.DATOS_CRA_DIR,
    path.join(process.cwd(), 'datos', 'cra'),
    path.join(process.cwd(), 'datos', 'procesados'),
    '/home/almalinux/hackaton/datos/procesados',
    '/home/gemini/recursos-cra/procesados',
  ].filter(Boolean) as string[];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'sectores_resumen.json'))) return dir;
  }
  return null;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function seedIfEmpty(): Promise<void> {
  const existing = await getSectoresInternal();
  if (existing.length > 0) return;

  const dir = resolveDatosDir();
  if (!dir) return;

  const sectores = JSON.parse(fs.readFileSync(path.join(dir, 'sectores_resumen.json'), 'utf8')) as Array<{
    zona: number;
    sector: string;
    referencia_ha: number;
    segura_ha: number;
    perdida_ha: number;
    ganancia_ha: number;
    altura_mediana_m: number;
    bbox_wgs84: [number, number, number, number];
    centro_wgs84: { lat: number; lon: number };
  }>;

  const carbonoPlan = JSON.parse(fs.readFileSync(path.join(dir, 'carbono_plan_validacion.json'), 'utf8')) as {
    riesgo_sectores?: Array<{ zona: number; riesgo_medio: number }>;
    carbono_azul?: { sect?: Array<{ k: string; tC: number }> };
  };

  const parchesGeo = JSON.parse(fs.readFileSync(path.join(dir, 'parches_riesgo.geojson'), 'utf8')) as {
    features?: Array<{ properties?: Record<string, unknown>; geometry?: unknown }>;
  };

  const riesgoByZona = new Map((carbonoPlan.riesgo_sectores || []).map((r) => [r.zona, r]));
  const carbByZona = new Map((carbonoPlan.carbono_azul?.sect || []).map((c) => [Number(c.k), c]));

  for (const s of sectores) {
    const slug = ZONA_TO_SLUG[s.zona] || `zona_${s.zona}`;
    const r = riesgoByZona.get(s.zona);
    const c = carbByZona.get(s.zona);
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84;
    const riskVal = r?.riesgo_medio ?? 0.35;
    const nivel = riskVal >= 0.42 ? 'alto' : riskVal >= 0.35 ? 'medio' : 'bajo';

    await upsertSector({
      id: slug,
      zona_numero: s.zona,
      nombre: s.sector,
      hectareas: s.referencia_ha,
      hectareas_segura: s.segura_ha,
      hectareas_perdida: s.perdida_ha,
      hectareas_ganancia: s.ganancia_ha,
      altura_mediana_m: s.altura_mediana_m,
      carbono_tc: c?.tC ?? null,
      nivel_riesgo: nivel,
      riesgo_indice: r?.riesgo_medio ?? null,
      centro_lat: s.centro_wgs84.lat,
      centro_lon: s.centro_wgs84.lon,
      bbox_geojson: s.bbox_wgs84,
      poligono_geojson: {
        type: 'Polygon',
        coordinates: [
          [
            [minLon, minLat],
            [maxLon, minLat],
            [maxLon, maxLat],
            [minLon, maxLat],
            [minLon, minLat],
          ],
        ],
      },
    });
  }

  let idx = 0;
  for (const feat of parchesGeo.features || []) {
    const p = feat.properties || {};
    idx += 1;
    await upsertParcheRiesgo({
      parche_codigo: Number(p.id ?? idx),
      sector_id: ZONA_TO_SLUG[Number(p.z ?? 1)] || 'mallorquin',
      nombre: String(p.n ?? `Parche ${idx}`),
      hectareas: Number(p.ha ?? 0),
      indice_riesgo: Number(p.r ?? 0),
      amenaza: Number(p.a ?? 0),
      vulnerabilidad: Number(p.v ?? 0),
      causa_principal: String(p.p ?? 'presión antrópica'),
      poligono_geojson: feat.geometry,
    });
  }
}

export async function ensureDb(): Promise<DbMode> {
  const st = getState();
  if (st.initialized) return st.mode;
  if (st.initPromise) return st.initPromise;

  st.initPromise = (async () => {
    const hasPg = Boolean(process.env.DATABASE_URL || process.env.PGPASSWORD);
    if (hasPg) {
      try {
        const cfg = process.env.DATABASE_URL
          ? { connectionString: process.env.DATABASE_URL }
          : {
              host: process.env.PGHOST || '127.0.0.1',
              port: Number(process.env.PGPORT || 5432),
              user: process.env.PGUSER || 'manglar',
              password: process.env.PGPASSWORD,
              database: process.env.PGDATABASE || 'manglar_db',
            };
        const pool = new Pool({ ...cfg, connectionTimeoutMillis: 4000 });
        await pool.query('SELECT 1');
        const schemaPath = path.join(process.cwd(), 'db', 'schema.sql');
        if (fs.existsSync(schemaPath)) {
          await pool.query(fs.readFileSync(schemaPath, 'utf8'));
        }
        st.pool = pool;
        st.mode = 'postgres';
        st.initialized = true;
        await seedIfEmpty();
        return st.mode;
      } catch (err) {
        console.warn('[db] PostgreSQL no disponible, usando fallback JSON:', (err as Error).message);
        if (st.pool) {
          try {
            await st.pool.end();
          } catch {
            // noop
          }
          st.pool = null;
        }
      }
    }

    loadFallback();
    st.mode = 'fallback_json';
    st.initialized = true;
    await seedIfEmpty();
    return st.mode;
  })();

  return st.initPromise;
}

export function getDbMode(): DbMode {
  return getState().mode;
}

async function getSectoresInternal(): Promise<SectorManglar[]> {
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    const { rows } = await st.pool.query<SectorManglar>(
      'SELECT * FROM sectores_manglar ORDER BY zona_numero ASC'
    );
    return rows;
  }
  return Object.values(st.store.sectores).sort((a, b) => a.zona_numero - b.zona_numero);
}

export async function getSectores(): Promise<SectorManglar[]> {
  await ensureDb();
  return getSectoresInternal();
}

export async function upsertSector(s: SectorManglar): Promise<void> {
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    await st.pool.query(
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
        s.id,
        s.zona_numero,
        s.nombre,
        s.hectareas,
        s.hectareas_segura,
        s.hectareas_perdida,
        s.hectareas_ganancia,
        s.altura_mediana_m,
        s.carbono_tc,
        s.nivel_riesgo,
        s.riesgo_indice,
        s.centro_lat,
        s.centro_lon,
        JSON.stringify(s.bbox_geojson),
        JSON.stringify(s.poligono_geojson),
      ]
    );
    return;
  }
  st.store.sectores[s.id] = { ...s, actualizado_at: new Date().toISOString() };
  saveFallback();
}

export async function upsertParcheRiesgo(p: ParcheRiesgo): Promise<void> {
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    await st.pool.query(
      `INSERT INTO parches_riesgo
        (parche_codigo, sector_id, nombre, hectareas, indice_riesgo, amenaza, vulnerabilidad, causa_principal, poligono_geojson)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (parche_codigo, nombre) DO UPDATE SET
         sector_id=EXCLUDED.sector_id, hectareas=EXCLUDED.hectareas, indice_riesgo=EXCLUDED.indice_riesgo,
         amenaza=EXCLUDED.amenaza, vulnerabilidad=EXCLUDED.vulnerabilidad,
         causa_principal=EXCLUDED.causa_principal, poligono_geojson=EXCLUDED.poligono_geojson`,
      [
        p.parche_codigo,
        p.sector_id,
        p.nombre,
        p.hectareas,
        p.indice_riesgo,
        p.amenaza,
        p.vulnerabilidad,
        p.causa_principal,
        JSON.stringify(p.poligono_geojson),
      ]
    );
    return;
  }
  const idx = st.store.parches_riesgo.findIndex(
    (x) => x.parche_codigo === p.parche_codigo && x.nombre === p.nombre
  );
  if (idx >= 0) st.store.parches_riesgo[idx] = p;
  else st.store.parches_riesgo.push(p);
  saveFallback();
}

export async function countNearbyReports(
  lat: number,
  lon: number,
  hours = 48,
  radiusMeters = 500
): Promise<number> {
  await ensureDb();
  const st = getState();
  const since = new Date(Date.now() - hours * 3600 * 1000);
  if (st.mode === 'postgres' && st.pool) {
    const { rows } = await st.pool.query<{ latitud: string; longitud: string }>(
      `SELECT latitud, longitud FROM reportes_ciudadanos
       WHERE timestamp_creacion >= $1 AND estado_expediente <> 'descartado'`,
      [since.toISOString()]
    );
    return rows.filter((r) => haversineMeters(lat, lon, Number(r.latitud), Number(r.longitud)) <= radiusMeters)
      .length;
  }
  return st.store.reportes.filter(
    (r) =>
      r.estado_expediente !== 'descartado' &&
      new Date(r.timestamp_creacion) >= since &&
      haversineMeters(lat, lon, Number(r.latitud), Number(r.longitud)) <= radiusMeters
  ).length;
}

export async function createReporte(
  r: ReporteInput
): Promise<{ reporte: ReporteRecord; duplicado: boolean }> {
  await ensureDb();
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    if (r.client_uuid) {
      const existing = await st.pool.query<ReporteRecord>(
        'SELECT * FROM reportes_ciudadanos WHERE client_uuid = $1',
        [r.client_uuid]
      );
      if (existing.rows.length > 0) return { reporte: existing.rows[0], duplicado: true };
    }
    const { rows } = await st.pool.query<ReporteRecord>(
      `INSERT INTO reportes_ciudadanos
        (client_uuid, radicado_local, creado_offline_at, latitud, longitud, precision_gps, sector_id, dentro_poligono,
         distancia_manglar_m, prioridad, severidad, categoria, descripcion, foto_base64_o_path, foto_hash,
         perfil_actor, nombre_actor, institucion, anonimo, contacto_privado, reportes_cercanos_48h, corroboracion_clima, estado_expediente,
         video_data_url, fotos, audio_transcript)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
       RETURNING *`,
      [
        r.client_uuid || null,
        r.radicado_local || null,
        r.creado_offline_at || null,
        r.latitud,
        r.longitud,
        r.precision_gps ?? null,
        r.sector_id || null,
        Boolean(r.dentro_poligono),
        r.distancia_manglar_m ?? null,
        r.prioridad || 'MEDIA',
        r.severidad || 'normal',
        r.categoria,
        r.descripcion || '',
        r.foto_base64_o_path || null,
        r.foto_hash || null,
        r.perfil_actor || 'ciudadano',
        r.nombre_actor || null,
        r.institucion || null,
        r.anonimo !== false,
        r.contacto_privado || null,
        r.reportes_cercanos_48h || 0,
        r.corroboracion_clima ? JSON.stringify(r.corroboracion_clima) : null,
        r.estado_expediente || 'recibido',
        r.video_data_url || null,
        r.fotos ? JSON.stringify(r.fotos) : null,
        r.audio_transcript || null,
      ]
    );
    return { reporte: rows[0], duplicado: false };
  }

  if (r.client_uuid) {
    const existing = st.store.reportes.find((x) => x.client_uuid === r.client_uuid);
    if (existing) return { reporte: existing, duplicado: true };
  }
  st.store.seq_reporte += 1;
  const now = new Date().toISOString();
  const row: ReporteRecord = {
    id: st.store.seq_reporte,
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
    actualizado_at: now,
    video_data_url: r.video_data_url || null,
    fotos: r.fotos || null,
    audio_transcript: r.audio_transcript || null,
  };
  st.store.reportes.unshift(row);
  saveFallback();
  return { reporte: row, duplicado: false };
}

export async function saveAnalisisIA(reporteId: number, ia: AnalisisIAInput): Promise<void> {
  await ensureDb();
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    await st.pool.query(
      `INSERT INTO analisis_ia
        (reporte_id, es_manglar, coincide_reporte, es_spam, tipo_amenaza, elementos_visibles, score_confianza, motivo, modelo_usado, respuesta_ia_raw)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (reporte_id) DO UPDATE SET
         es_manglar=EXCLUDED.es_manglar, coincide_reporte=EXCLUDED.coincide_reporte,
         es_spam=EXCLUDED.es_spam, tipo_amenaza=EXCLUDED.tipo_amenaza,
         elementos_visibles=EXCLUDED.elementos_visibles, score_confianza=EXCLUDED.score_confianza,
         motivo=EXCLUDED.motivo, modelo_usado=EXCLUDED.modelo_usado, respuesta_ia_raw=EXCLUDED.respuesta_ia_raw`,
      [
        reporteId,
        ia.es_manglar,
        ia.coincide_reporte,
        ia.es_spam,
        ia.tipo_amenaza || null,
        JSON.stringify(ia.elementos_visibles || []),
        ia.score_confianza,
        ia.motivo || '',
        ia.modelo_usado || 'deepseek-vision',
        JSON.stringify(ia.respuesta_ia_raw || ia),
      ]
    );
    return;
  }
  st.store.seq_ia += 1;
  st.store.analisis_ia[String(reporteId)] = {
    id: st.store.seq_ia,
    reporte_id: reporteId,
    ...ia,
    creado_at: new Date().toISOString(),
  };
  saveFallback();
}

export async function updateReporteEstado(
  id: number | string,
  estado: string,
  notasCra: string | null = null,
  prioridad: string | null = null
): Promise<ReporteRecord | null> {
  await ensureDb();
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    const { rows } = await st.pool.query<ReporteRecord>(
      `UPDATE reportes_ciudadanos
       SET estado_expediente = $2,
           notas_cra = COALESCE($3, notas_cra),
           prioridad = COALESCE($4, prioridad),
           actualizado_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [Number(id), estado, notasCra, prioridad]
    );
    return rows[0] || null;
  }
  const rep = st.store.reportes.find((x) => x.id === Number(id));
  if (!rep) return null;
  rep.estado_expediente = estado;
  if (notasCra != null) rep.notas_cra = notasCra;
  if (prioridad != null) rep.prioridad = prioridad;
  rep.actualizado_at = new Date().toISOString();
  saveFallback();
  return rep;
}

export interface ListReportesFilters {
  sector?: string | null;
  estado?: string | null;
  categoria?: string | null;
  desde?: string | null;
  hasta?: string | null;
  limit?: number | string | null;
}

export async function listReportes(filters: ListReportesFilters = {}): Promise<ReporteRecord[]> {
  await ensureDb();
  const st = getState();
  const { sector, estado, categoria, desde, hasta, limit = 200 } = filters;

  if (st.mode === 'postgres' && st.pool) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (sector) {
      params.push(sector);
      where.push(`r.sector_id = $${params.length}`);
    }
    if (estado) {
      params.push(estado);
      where.push(`r.estado_expediente = $${params.length}`);
    }
    if (categoria) {
      params.push(categoria);
      where.push(`r.categoria = $${params.length}`);
    }
    if (desde) {
      params.push(desde);
      where.push(`r.timestamp_creacion >= $${params.length}`);
    }
    if (hasta) {
      params.push(hasta);
      where.push(`r.timestamp_creacion <= $${params.length}`);
    }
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
    const { rows } = await st.pool.query<ReporteRecord>(sql, params);
    return rows;
  }

  return st.store.reportes
    .filter((r) => {
      if (sector && r.sector_id !== sector) return false;
      if (estado && r.estado_expediente !== estado) return false;
      if (categoria && r.categoria !== categoria) return false;
      if (desde && new Date(r.timestamp_creacion) < new Date(desde)) return false;
      if (hasta && new Date(r.timestamp_creacion) > new Date(hasta)) return false;
      return true;
    })
    .slice(0, Math.min(Number(limit) || 200, 1000))
    .map((r) => {
      const a = st.store.analisis_ia[String(r.id)];
      return {
        ...r,
        ia_es_manglar: a ? a.es_manglar : null,
        ia_coincide_reporte: a ? a.coincide_reporte : null,
        ia_es_spam: a ? a.es_spam : null,
        ia_tipo_amenaza: a ? (a.tipo_amenaza ?? null) : null,
        ia_elementos_visibles: a ? (a.elementos_visibles ?? null) : null,
        ia_score_confianza: a ? a.score_confianza : null,
        ia_motivo: a ? a.motivo : null,
        ia_modelo_usado: a ? a.modelo_usado : null,
      };
    });
}

export async function getReporteById(id: number | string): Promise<ReporteRecord | null> {
  const rows = await listReportes({ limit: 1000 });
  return rows.find((r) => r.id === Number(id)) || null;
}

export async function saveTelemetria(t: TelemetriaInput): Promise<void> {
  await ensureDb();
  const st = getState();
  if (st.mode === 'postgres' && st.pool) {
    await st.pool.query(
      `INSERT INTO telemetria_ambiental
        (sector_id, temperatura, humedad, precipitacion, viento, radiacion, oleaje, indice_estres, nivel_alerta_clima, raw_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        t.sector_id,
        t.temperatura,
        t.humedad,
        t.precipitacion,
        t.viento,
        t.radiacion,
        t.oleaje,
        t.indice_estres,
        t.nivel_alerta_clima,
        JSON.stringify(t.raw_json || {}),
      ]
    );
    return;
  }
  st.store.seq_telemetria += 1;
  st.store.telemetria.unshift({
    id: st.store.seq_telemetria,
    timestamp: new Date().toISOString(),
    ...t,
  });
  if (st.store.telemetria.length > 200) st.store.telemetria.length = 200;
  saveFallback();
}
