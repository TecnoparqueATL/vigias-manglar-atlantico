import fs from 'fs';
import path from 'path';
import { resolveDatosDir } from './db';

export const ZONA_META: Record<number, { id: string; nombre: string; prioridad_base: string }> = {
  1: { id: 'mallorquin', nombre: 'Mallorquín – Bocas de Ceniza', prioridad_base: 'ALTA' },
  2: { id: 'puerto_colombia', nombre: 'Puerto Colombia – Balboa – Puerto Velero', prioridad_base: 'ALTA' },
  3: { id: 'tubara_juan_acosta', nombre: 'Tubará – Juan de Acosta', prioridad_base: 'MEDIA' },
  4: { id: 'totumo_galerazamba', nombre: 'Totumo – Astilleros – Galerazamba', prioridad_base: 'ALTA' },
};

export interface ValidacionGeoResult {
  latitud: number;
  longitud: number;
  precision_gps: number | null;
  ajuste_manual: boolean;
  dentro_poligono: boolean;
  interseca_por_incertidumbre_gps: boolean;
  en_zona_amortiguamiento: boolean;
  fuera_de_ecosistema: boolean;
  en_parche_riesgo: boolean;
  parche_riesgo_info: Record<string, unknown> | null;
  distancia_manglar_m: number | null;
  sector_id: string | null;
  sector_cercano_id: string | null;
  sector_nombre: string;
  prioridad: 'ALTA' | 'MEDIA' | 'CONTROLADA' | 'FUERA_DE_ZONA';
  confiabilidad_gps: string;
  // Capa oficial KMZ Prioridades de Conservación C.R.A. (9.689 polígonos)
  prioridad_cra: string | null;
  accion_conservacion: string | null;
  unidad_hidrografica: string | null;
  escenario_cra: string | null;
  accion_regional_cra: string | null;
  requiere_severidad_critica: boolean;
}

interface PolyEntry {
  outer: Array<[number, number]>;
  holes: Array<Array<[number, number]>>;
  bbox: [number, number, number, number];
  props: Record<string, unknown>;
}

interface SectorResumen {
  zona: number;
  sector: string;
  bbox_wgs84: [number, number, number, number];
  centro_wgs84: { lat: number; lon: number };
}

interface GeoCache {
  dir: string | null;
  sectores: SectorResumen[];
  manglarPolys: PolyEntry[];
  riesgoPolys: PolyEntry[];
  prioridadesPolys: PolyEntry[];
}

const globalForGeo = globalThis as unknown as { __manglarGeoCacheV2?: GeoCache };

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Distancia exacta punto-a-segmento en metros (proyección equirectangular local < 1m de error en Atlántico)
function pointToSegmentMeters(
  lat: number,
  lon: number,
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const mPerDegLat = 111132.92;
  const mPerDegLon = 111319.49 * cosLat;

  const px = lon * mPerDegLon;
  const py = lat * mPerDegLat;
  const ax = lon1 * mPerDegLon;
  const ay = lat1 * mPerDegLat;
  const bx = lon2 * mPerDegLon;
  const by = lat2 * mPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function pointToBBoxMinMeters(lat: number, lon: number, bbox: [number, number, number, number]): number {
  const [minX, minY, maxX, maxY] = bbox;
  const clampedLon = Math.max(minX, Math.min(maxX, lon));
  const clampedLat = Math.max(minY, Math.min(maxY, lat));
  if (clampedLon === lon && clampedLat === lat) return 0;
  return haversineMeters(lat, lon, clampedLat, clampedLon);
}

function pointInRing(lon: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPoly(lon: number, lat: number, poly: PolyEntry): boolean {
  const [minX, minY, maxX, maxY] = poly.bbox;
  if (lon < minX || lon > maxX || lat < minY || lat > maxY) return false;
  if (!pointInRing(lon, lat, poly.outer)) return false;
  for (const hole of poly.holes) {
    if (pointInRing(lon, lat, hole)) return false;
  }
  return true;
}

function computeRingBBox(ring: Array<[number, number]>): [number, number, number, number] {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function extractPolys(geojson: {
  features?: Array<{ geometry?: { type: string; coordinates: unknown }; properties?: Record<string, unknown> }>;
}): PolyEntry[] {
  const out: PolyEntry[] = [];
  if (!geojson?.features) return out;
  for (const f of geojson.features) {
    const g = f.geometry;
    if (!g) continue;
    const polys =
      g.type === 'Polygon'
        ? [g.coordinates as Array<Array<[number, number]>>]
        : g.type === 'MultiPolygon'
          ? (g.coordinates as Array<Array<Array<[number, number]>>>)
          : [];
    for (const poly of polys) {
      if (!poly || !poly[0] || poly[0].length < 3) continue;
      out.push({
        outer: poly[0],
        holes: poly.slice(1),
        bbox: computeRingBBox(poly[0]),
        props: f.properties || {},
      });
    }
  }
  return out;
}

function loadGeoData(): GeoCache {
  if (globalForGeo.__manglarGeoCacheV2) return globalForGeo.__manglarGeoCacheV2;
  const dir = resolveDatosDir();
  if (!dir) {
    const empty: GeoCache = { dir: null, sectores: [], manglarPolys: [], riesgoPolys: [], prioridadesPolys: [] };
    globalForGeo.__manglarGeoCacheV2 = empty;
    return empty;
  }
  const sectores = JSON.parse(fs.readFileSync(path.join(dir, 'sectores_resumen.json'), 'utf8')) as SectorResumen[];
  const manglarGeo = JSON.parse(fs.readFileSync(path.join(dir, 'manglar_probable_2025.geojson'), 'utf8'));
  const riesgoGeo = JSON.parse(fs.readFileSync(path.join(dir, 'parches_riesgo.geojson'), 'utf8'));

  let prioridadesPolys: PolyEntry[] = [];
  const prioPath = path.join(dir, 'prioridades_conservacion_manglar.geojson');
  if (fs.existsSync(prioPath)) {
    const prioGeo = JSON.parse(fs.readFileSync(prioPath, 'utf8'));
    prioridadesPolys = extractPolys(prioGeo);
  }

  const loaded: GeoCache = {
    dir,
    sectores,
    manglarPolys: extractPolys(manglarGeo),
    riesgoPolys: extractPolys(riesgoGeo),
    prioridadesPolys,
  };
  globalForGeo.__manglarGeoCacheV2 = loaded;
  return loaded;
}

export function validarUbicacion(
  lat: number | string,
  lon: number | string,
  accuracy: number | string | null = null,
  ajusteManual = false
): ValidacionGeoResult {
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
    throw new Error('Coordenadas inválidas');
  }

  const data = loadGeoData();

  // 1. Point-in-Polygon exacto sobre manglar_probable_2025.geojson + distancia exacta punto-a-segmento (<1m)
  let dentroPoligono = false;
  let minDistManglar = Infinity;

  for (const poly of data.manglarPolys) {
    if (pointInPoly(lonNum, latNum, poly)) {
      dentroPoligono = true;
      minDistManglar = 0;
      break;
    }
    const bboxDist = pointToBBoxMinMeters(latNum, lonNum, poly.bbox);
    if (bboxDist >= minDistManglar) continue;

    const ring = poly.outer;
    for (let i = 0; i < ring.length - 1; i++) {
      const d = pointToSegmentMeters(latNum, lonNum, ring[i][1], ring[i][0], ring[i + 1][1], ring[i + 1][0]);
      if (d < minDistManglar) minDistManglar = d;
    }
  }

  // 2. Cruce espacial contra parches críticos de riesgo
  let enParcheRiesgo = false;
  let parcheInfo: Record<string, unknown> | null = null;
  for (const poly of data.riesgoPolys) {
    if (pointInPoly(lonNum, latNum, poly)) {
      enParcheRiesgo = true;
      parcheInfo = poly.props;
      break;
    }
  }

  // 3. Cruce espacial contra capa oficial KMZ: Prioridades de Conservación C.R.A. (9.689 polígonos)
  let prioridadCra: string | null = null;
  let accionConservacion: string | null = null;
  let unidadHidrografica: string | null = null;
  let escenarioCra: string | null = null;
  let accionRegionalCra: string | null = null;

  for (const poly of data.prioridadesPolys) {
    if (pointInPoly(lonNum, latNum, poly)) {
      prioridadCra = poly.props.prioridad != null ? String(poly.props.prioridad) : null;
      accionConservacion = poly.props.accion != null ? String(poly.props.accion) : null;
      unidadHidrografica =
        poly.props.unidad_hidrografica != null
          ? String(poly.props.unidad_hidrografica)
          : poly.props.nombre != null
            ? String(poly.props.nombre)
            : null;
      escenarioCra = poly.props.escenario != null ? String(poly.props.escenario) : null;
      accionRegionalCra = poly.props.accion_regional != null ? String(poly.props.accion_regional) : null;
      break;
    }
  }

  // Regla oficial C.R.A.: prioridad "Alto" o acción "Preservación" / "Restauración" -> severidad crítica
  const accionNorm = (accionConservacion || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const prioNorm = (prioridadCra || '').toLowerCase();
  const requiereSeveridadCritica =
    prioNorm === 'alto' || accionNorm === 'preservacion' || accionNorm === 'restauracion';

  // 4. Sector oficial del Atlántico
  let sectorMatch: { id: string; nombre: string; zona: number; distancia_centro_m: number } | null = null;
  let minSectorDist = Infinity;
  for (const s of data.sectores) {
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84;
    const insideBBox = lonNum >= minLon && lonNum <= maxLon && latNum >= minLat && latNum <= maxLat;
    const dCenter = haversineMeters(latNum, lonNum, s.centro_wgs84.lat, s.centro_wgs84.lon);
    const meta = ZONA_META[s.zona] || { id: `zona_${s.zona}`, nombre: s.sector, prioridad_base: 'MEDIA' };
    if (insideBBox) {
      sectorMatch = { id: meta.id, nombre: meta.nombre, zona: s.zona, distancia_centro_m: Math.round(dCenter) };
      break;
    }
    if (dCenter < minSectorDist) {
      minSectorDist = dCenter;
      sectorMatch = { id: meta.id, nombre: meta.nombre, zona: s.zona, distancia_centro_m: Math.round(dCenter) };
    }
  }

  const distM = Number.isFinite(minDistManglar) ? Math.round(minDistManglar) : null;
  const acc = accuracy != null ? Number(accuracy) : null;
  const intersecaPorGps = !dentroPoligono && distM !== null && acc !== null && distM <= acc;
  const enAmortiguamiento = !dentroPoligono && distM !== null && distM <= 500;
  const fueraDeEcosistema = distM !== null && distM > 2000 && !prioridadCra;

  let prioridad: ValidacionGeoResult['prioridad'] = 'MEDIA';
  if (enParcheRiesgo || dentroPoligono || requiereSeveridadCritica) prioridad = 'ALTA';
  else if (enAmortiguamiento || intersecaPorGps || prioridadCra) prioridad = 'MEDIA';
  else if (fueraDeEcosistema) prioridad = 'FUERA_DE_ZONA';
  else prioridad = 'CONTROLADA';

  let confiabilidadGps = 'MEDIA';
  if (fueraDeEcosistema) confiabilidadGps = 'BAJA_FUERA_DE_ECOSISTEMA';
  else if (ajusteManual) confiabilidadGps = 'ALTA_AJUSTE_MANUAL';
  else if (acc !== null && acc <= 15 && (dentroPoligono || enAmortiguamiento || intersecaPorGps)) {
    confiabilidadGps = 'ALTA';
  } else if (acc !== null && acc > 50) {
    confiabilidadGps = 'BAJA_PRECISION_GPS';
  }

  return {
    latitud: Number(latNum.toFixed(7)),
    longitud: Number(lonNum.toFixed(7)),
    precision_gps: acc,
    ajuste_manual: Boolean(ajusteManual),
    dentro_poligono: dentroPoligono,
    interseca_por_incertidumbre_gps: intersecaPorGps,
    en_zona_amortiguamiento: enAmortiguamiento,
    fuera_de_ecosistema: fueraDeEcosistema,
    en_parche_riesgo: enParcheRiesgo,
    parche_riesgo_info: parcheInfo,
    distancia_manglar_m: distM,
    sector_id: fueraDeEcosistema ? null : sectorMatch ? sectorMatch.id : null,
    sector_cercano_id: sectorMatch ? sectorMatch.id : null,
    sector_nombre: sectorMatch ? sectorMatch.nombre : 'Atlántico',
    prioridad,
    confiabilidad_gps: confiabilidadGps,
    prioridad_cra: prioridadCra,
    accion_conservacion: accionConservacion,
    unidad_hidrografica: unidadHidrografica,
    escenario_cra: escenarioCra,
    accion_regional_cra: accionRegionalCra,
    requiere_severidad_critica: requiereSeveridadCritica,
  };
}
