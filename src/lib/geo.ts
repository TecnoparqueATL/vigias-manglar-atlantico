import type { EvaluacionEspacial, SectorResumen } from './types';

export function formatCoordBrand(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'O';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

export function formatFechaBrand(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()} · ${hh}:${mm}`;
}

export function formatCodigoExpediente(localId: string, remoteId?: string | number): string {
  const raw = String(remoteId ?? localId);
  const digits = raw.replace(/\D/g, '').slice(-4).padStart(4, '0');
  return `VM-2026-${digits}`;
}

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
  prioridadesGeojson?: GeoFeatureCollection | null;
}): EvaluacionEspacial {
  const { lat, lon, accuracy, sectores, manglarGeojson, riesgoGeojson, prioridadesGeojson } = params;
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

  // Intersección contra capa oficial C.R.A.: Prioridades de Conservación
  let prioridadCra: string | null = null;
  let accionConservacion: string | null = null;
  let unidadHidrografica: string | null = null;
  let escenarioCra: string | null = null;
  let accionRegionalCra: string | null = null;

  if (prioridadesGeojson?.features) {
    for (const feat of prioridadesGeojson.features) {
      if (pointInGeometry(lon, lat, feat.geometry)) {
        const p = feat.properties || {};
        prioridadCra = p.prioridad != null ? String(p.prioridad) : null;
        accionConservacion = p.accion != null ? String(p.accion) : null;
        unidadHidrografica =
          p.unidad_hidrografica != null
            ? String(p.unidad_hidrografica)
            : p.nombre != null
              ? String(p.nombre)
              : null;
        escenarioCra = p.escenario != null ? String(p.escenario) : null;
        accionRegionalCra = p.accion_regional != null ? String(p.accion_regional) : null;
        break;
      }
    }
  }

  const prioNorm = (prioridadCra || '').toLowerCase();
  const accionNorm = (accionConservacion || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const esCriticoCra =
    prioNorm === 'alto' || accionNorm === 'preservacion' || accionNorm === 'restauracion';

  let prioridad: EvaluacionEspacial['prioridad'] = 'MEDIA';
  let etiquetaZona = 'Borde costero o amortiguamiento';
  let fueraDeRango = false;

  if (parcheRiesgo) {
    prioridad = 'ALTA';
    etiquetaZona = `Parche en riesgo (${String(parcheRiesgo.causa || 'Presión detectada')})`;
  } else if (esCriticoCra) {
    prioridad = 'ALTA';
    etiquetaZona = `Prioridad C.R.A. ${prioridadCra || 'Alta'} (${accionConservacion || 'Preservación'}) · ${unidadHidrografica || escenarioCra || 'Manglar'}`;
  } else if (dentroManglar) {
    prioridad = 'ALTA';
    etiquetaZona = 'Zona núcleo de manglar probable';
  } else if (prioridadCra) {
    prioridad = 'MEDIA';
    etiquetaZona = `Prioridad C.R.A. ${prioridadCra} (${accionConservacion || 'Recuperación'}) · ${unidadHidrografica || escenarioCra || ''}`;
  } else if (distanciaSectorKm > 6) {
    prioridad = 'REVISION';
    etiquetaZona = 'Fuera de polígonos de manglar (> 6 km del sector)';
    fueraDeRango = true;
  } else {
    prioridad = 'MEDIA';
    etiquetaZona = 'Zona de amortiguamiento o recuperación';
  }

  let confiabilidadGps: EvaluacionEspacial['confiabilidad_gps'] = 'MEDIA';
  if (accuracy <= 15 && (dentroManglar || esCriticoCra || Boolean(prioridadCra))) {
    confiabilidadGps = 'ALTA';
  } else if (accuracy > 50 || fueraDeRango) {
    confiabilidadGps = 'BAJA';
  }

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
    prioridad_cra: prioridadCra,
    accion_conservacion: accionConservacion,
    unidad_hidrografica: unidadHidrografica,
    escenario_cra: escenarioCra,
    accion_regional_cra: accionRegionalCra,
  };
}
