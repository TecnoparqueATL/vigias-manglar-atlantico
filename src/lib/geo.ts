import type { EvaluacionEspacial, SectorResumen } from './types';

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function distanciaMetros(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lon: number, lat: number, coords: number[][][]): boolean {
  if (!coords?.length || !pointInRing(lon, lat, coords[0])) return false;
  for (let i = 1; i < coords.length; i++) {
    if (pointInRing(lon, lat, coords[i])) return false;
  }
  return true;
}

interface GeoGeometry {
  type: string;
  coordinates: unknown;
}

interface GeoFeatureCollection {
  features?: Array<{ geometry?: GeoGeometry; properties?: Record<string, unknown> }>;
}

export function pointInGeometry(lon: number, lat: number, geometry?: GeoGeometry): boolean {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    return pointInPolygonCoords(lon, lat, geometry.coordinates as number[][][]);
  }
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates as number[][][][]).some((poly) =>
      pointInPolygonCoords(lon, lat, poly)
    );
  }
  return false;
}

export function evaluarUbicacionOffline(params: {
  lat: number;
  lon: number;
  accuracy: number;
  sectores: SectorResumen[];
  manglarGeojson: GeoFeatureCollection | null;
  riesgoGeojson: GeoFeatureCollection | null;
}): EvaluacionEspacial {
  const { lat, lon, accuracy, sectores, manglarGeojson, riesgoGeojson } = params;
  let sectorDetectado: SectorResumen | null = null;
  let distanciaSectorKm = Infinity;

  for (const s of sectores || []) {
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84 || [];
    const enBbox = lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
    const dKm = distanciaMetros(lat, lon, s.centro_wgs84.lat, s.centro_wgs84.lon) / 1000;
    if (enBbox && (!sectorDetectado || dKm < distanciaSectorKm)) {
      sectorDetectado = s;
      distanciaSectorKm = dKm;
    } else if (!sectorDetectado && dKm < distanciaSectorKm) {
      sectorDetectado = s;
      distanciaSectorKm = dKm;
    }
  }

  let dentroManglar = false;
  if (manglarGeojson?.features) {
    for (const feat of manglarGeojson.features) {
      if (pointInGeometry(lon, lat, feat.geometry)) {
        dentroManglar = true;
        break;
      }
    }
  }

  let parcheRiesgo: Record<string, unknown> | null = null;
  if (riesgoGeojson?.features) {
    for (const feat of riesgoGeojson.features) {
      if (pointInGeometry(lon, lat, feat.geometry)) {
        parcheRiesgo = feat.properties || {};
        break;
      }
    }
  }

  let prioridad: EvaluacionEspacial['prioridad'] = 'MEDIA';
  let etiquetaZona = 'Zona de Amortiguamiento / Restauración';
  let fueraDeRango = false;

  if (parcheRiesgo) {
    prioridad = 'ALTA';
    etiquetaZona = `Parche Crítico en Riesgo (${String(parcheRiesgo.causa || 'Presión detectada')})`;
  } else if (dentroManglar) {
    prioridad = 'ALTA';
    etiquetaZona = 'Zona Núcleo / Manglar Probable Oficial';
  } else if (distanciaSectorKm > 6) {
    prioridad = 'REVISION';
    etiquetaZona = 'Fuera de polígonos de manglar (> 6 km del sector)';
    fueraDeRango = true;
  } else {
    prioridad = 'MEDIA';
    etiquetaZona = 'Zona de Amortiguamiento / Borde costero';
  }

  let confiabilidadGps: EvaluacionEspacial['confiabilidad_gps'] = 'MEDIA';
  if (accuracy <= 15 && dentroManglar) confiabilidadGps = 'ALTA';
  else if (accuracy > 50 || fueraDeRango) confiabilidadGps = 'BAJA';

  return {
    sector: sectorDetectado ? sectorDetectado.sector : 'Atlántico (general)',
    zona_id: sectorDetectado ? sectorDetectado.zona : null,
    distancia_sector_km: Number(distanciaSectorKm.toFixed(2)),
    dentro_manglar: dentroManglar,
    en_parche_riesgo: Boolean(parcheRiesgo),
    parche_info: parcheRiesgo,
    prioridad,
    etiqueta_zona: etiquetaZona,
    confiabilidad_gps: confiabilidadGps,
    fuera_de_rango: fueraDeRango,
  };
}
