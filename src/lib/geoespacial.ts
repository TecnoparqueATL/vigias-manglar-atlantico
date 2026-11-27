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
  dentro_poligono: boolean;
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
}

interface RingEntry {
  ring: Array<[number, number]>;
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
  manglarRings: RingEntry[];
  riesgoRings: RingEntry[];
}

const globalForGeo = globalThis as unknown as { __manglarGeoCache?: GeoCache };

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

function extractRingsWithBBox(geojson: {
  features?: Array<{ geometry?: { type: string; coordinates: unknown }; properties?: Record<string, unknown> }>;
}): RingEntry[] {
  const out: RingEntry[] = [];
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
      if (!poly || !poly[0]) continue;
      const outer = poly[0];
      out.push({ ring: outer, bbox: computeRingBBox(outer), props: f.properties || {} });
    }
  }
  return out;
}

function loadGeoData(): GeoCache {
  if (globalForGeo.__manglarGeoCache) return globalForGeo.__manglarGeoCache;
  const dir = resolveDatosDir();
  if (!dir) {
    const empty: GeoCache = { dir: null, sectores: [], manglarRings: [], riesgoRings: [] };
    globalForGeo.__manglarGeoCache = empty;
    return empty;
  }
  const sectores = JSON.parse(fs.readFileSync(path.join(dir, 'sectores_resumen.json'), 'utf8')) as SectorResumen[];
  const manglarGeo = JSON.parse(fs.readFileSync(path.join(dir, 'manglar_probable_2025.geojson'), 'utf8'));
  const riesgoGeo = JSON.parse(fs.readFileSync(path.join(dir, 'parches_riesgo.geojson'), 'utf8'));
  const loaded: GeoCache = {
    dir,
    sectores,
    manglarRings: extractRingsWithBBox(manglarGeo),
    riesgoRings: extractRingsWithBBox(riesgoGeo),
  };
  globalForGeo.__manglarGeoCache = loaded;
  return loaded;
}

export function validarUbicacion(
  lat: number | string,
  lon: number | string,
  accuracy: number | string | null = null
): ValidacionGeoResult {
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
    throw new Error('Coordenadas inválidas');
  }

  const data = loadGeoData();

  let dentroPoligono = false;
  let minDistManglar = Infinity;

  for (const item of data.manglarRings) {
    const [minX, minY, maxX, maxY] = item.bbox;
    if (lonNum >= minX && lonNum <= maxX && latNum >= minY && latNum <= maxY) {
      if (pointInRing(lonNum, latNum, item.ring)) {
        dentroPoligono = true;
        minDistManglar = 0;
        break;
      }
    }
    const step = Math.max(1, Math.floor(item.ring.length / 8));
    for (let i = 0; i < item.ring.length; i += step) {
      const d = haversineMeters(latNum, lonNum, item.ring[i][1], item.ring[i][0]);
      if (d < minDistManglar) minDistManglar = d;
    }
  }

  let enParcheRiesgo = false;
  let parcheInfo: Record<string, unknown> | null = null;
  for (const item of data.riesgoRings) {
    const [minX, minY, maxX, maxY] = item.bbox;
    if (lonNum >= minX && lonNum <= maxX && latNum >= minY && latNum <= maxY) {
      if (pointInRing(lonNum, latNum, item.ring)) {
        enParcheRiesgo = true;
        parcheInfo = item.props;
        break;
      }
    }
  }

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
  const enAmortiguamiento = !dentroPoligono && distM !== null && distM <= 500;
  const fueraDeEcosistema = distM !== null && distM > 2000;

  let prioridad: ValidacionGeoResult['prioridad'] = 'MEDIA';
  if (enParcheRiesgo || dentroPoligono) prioridad = 'ALTA';
  else if (enAmortiguamiento) prioridad = 'MEDIA';
  else if (fueraDeEcosistema) prioridad = 'FUERA_DE_ZONA';
  else prioridad = 'CONTROLADA';

  let confiabilidadGps = 'MEDIA';
  const acc = accuracy != null ? Number(accuracy) : null;
  if (fueraDeEcosistema) confiabilidadGps = 'BAJA_FUERA_DE_ECOSISTEMA';
  else if (acc !== null && acc <= 15 && (dentroPoligono || enAmortiguamiento)) confiabilidadGps = 'ALTA';
  else if (acc !== null && acc > 50) confiabilidadGps = 'BAJA_PRECISION_GPS';

  return {
    latitud: Number(latNum.toFixed(7)),
    longitud: Number(lonNum.toFixed(7)),
    precision_gps: acc,
    dentro_poligono: dentroPoligono,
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
  };
}
