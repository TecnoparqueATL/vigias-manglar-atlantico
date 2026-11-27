// Motor espacial offline (Point-in-Polygon + Haversine) sobre capas WGS84 de la C.R.A.

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function distanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(lon, lat, coords) {
  if (!coords || !coords.length) return false;
  if (!pointInRing(lon, lat, coords[0])) return false;
  for (let i = 1; i < coords.length; i++) {
    if (pointInRing(lon, lat, coords[i])) return false;
  }
  return true;
}

export function pointInGeometry(lon, lat, geometry) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    return pointInPolygonCoords(lon, lat, geometry.coordinates);
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => pointInPolygonCoords(lon, lat, poly));
  }
  return false;
}

export function evaluarUbicacionOffline({ lat, lon, accuracy, sectores, manglarGeojson, riesgoGeojson }) {
  // 1. Detectar sector por bbox o centro más cercano
  let sectorDetectado = null;
  let distanciaSectorKm = Infinity;

  for (const s of sectores || []) {
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84 || [];
    const enBbox =
      lon >= minLon && lon <= maxLon && lat >= minLat && lat <= maxLat;
    const dKm = distanciaMetros(lat, lon, s.centro_wgs84.lat, s.centro_wgs84.lon) / 1000;
    if (enBbox && (!sectorDetectado || dKm < distanciaSectorKm)) {
      sectorDetectado = s;
      distanciaSectorKm = dKm;
    } else if (!sectorDetectado && dKm < distanciaSectorKm) {
      sectorDetectado = s;
      distanciaSectorKm = dKm;
    }
  }

  // 2. Point-in-Polygon contra manglar_probable_2025.geojson
  let dentroManglar = false;
  if (manglarGeojson && Array.isArray(manglarGeojson.features)) {
    for (const feat of manglarGeojson.features) {
      if (pointInGeometry(lon, lat, feat.geometry)) {
        dentroManglar = true;
        break;
      }
    }
  }

  // 3. Point-in-Polygon contra parches_riesgo.geojson
  let parcheRiesgo = null;
  if (riesgoGeojson && Array.isArray(riesgoGeojson.features)) {
    for (const feat of riesgoGeojson.features) {
      if (pointInGeometry(lon, lat, feat.geometry)) {
        parcheRiesgo = feat.properties || {};
        break;
      }
    }
  }

  // 4. Nivel de prioridad y confiabilidad GPS según reglas de reunión C.R.A.
  let prioridad = 'MEDIA';
  let etiquetaZona = 'Zona de Amortiguamiento / Restauración';
  let fueraDeRango = false;

  if (parcheRiesgo) {
    prioridad = 'ALTA';
    etiquetaZona = `Parche Crítico en Riesgo (${parcheRiesgo.causa || 'Presión detectada'})`;
  } else if (dentroManglar) {
    prioridad = 'ALTA';
    etiquetaZona = 'Zona Núcleo / Manglar Probable Oficial';
  } else if (distanciaSectorKm > 6) {
    prioridad = 'REVISION';
    etiquetaZona = 'Fuera de polígonos de manglar (> 2 km del sector)';
    fueraDeRango = true;
  } else {
    prioridad = 'MEDIA';
    etiquetaZona = 'Zona de Amortiguamiento / Borde costero';
  }

  let confiabilidadGps = 'MEDIA';
  if (typeof accuracy === 'number') {
    if (accuracy <= 15 && dentroManglar) confiabilidadGps = 'ALTA';
    else if (accuracy > 50 || fueraDeRango) confiabilidadGps = 'BAJA';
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
    fuera_de_rango: fueraDeRango
  };
}
