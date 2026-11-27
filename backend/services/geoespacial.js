const fs = require('fs');
const path = require('path');

const ZONA_META = {
  1: { id: 'mallorquin', nombre: 'Mallorquín – Bocas de Ceniza', prioridad_base: 'ALTA' },
  2: { id: 'puerto_colombia', nombre: 'Puerto Colombia – Balboa – Puerto Velero', prioridad_base: 'ALTA' },
  3: { id: 'tubara_juan_acosta', nombre: 'Tubará – Juan de Acosta', prioridad_base: 'MEDIA' },
  4: { id: 'totumo_galerazamba', nombre: 'Totumo – Astilleros – Galerazamba', prioridad_base: 'ALTA' }
};

let cache = null;

function resolveDatosDir() {
  const candidates = [
    process.env.DATOS_CRA_DIR,
    path.join(__dirname, '..', '..', 'datos', 'cra'),
    path.join(__dirname, '..', '..', 'datos', 'procesados'),
    '/home/gemini/recursos-cra/procesados'
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'sectores_resumen.json'))) return dir;
  }
  return null;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = (yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function computeRingBBox(ring) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function extractRingsWithBBox(geojson) {
  const out = [];
  if (!geojson || !geojson.features) return out;
  for (const f of geojson.features) {
    const g = f.geometry;
    if (!g) continue;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) {
      if (!poly || !poly[0]) continue;
      const outer = poly[0];
      out.push({ ring: outer, bbox: computeRingBBox(outer), props: f.properties || {} });
    }
  }
  return out;
}

function loadGeoData() {
  if (cache) return cache;
  const dir = resolveDatosDir();
  if (!dir) {
    cache = { dir: null, sectores: [], manglarRings: [], riesgoRings: [] };
    return cache;
  }
  const sectores = JSON.parse(fs.readFileSync(path.join(dir, 'sectores_resumen.json'), 'utf8'));
  const manglarGeo = JSON.parse(fs.readFileSync(path.join(dir, 'manglar_probable_2025.geojson'), 'utf8'));
  const riesgoGeo = JSON.parse(fs.readFileSync(path.join(dir, 'parches_riesgo.geojson'), 'utf8'));
  cache = {
    dir,
    sectores,
    manglarRings: extractRingsWithBBox(manglarGeo),
    riesgoRings: extractRingsWithBBox(riesgoGeo)
  };
  return cache;
}

function validarUbicacion(lat, lon, accuracy = null) {
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!Number.isFinite(latNum) || !Number.isFinite(lonNum)) {
    throw new Error('Coordenadas inválidas');
  }

  const data = loadGeoData();

  // 1. Verificar Point-in-Polygon exacto sobre manglar_probable_2025.geojson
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
    // Aproximación rápida de distancia al centro/vértices muestreados del anillo
    const step = Math.max(1, Math.floor(item.ring.length / 8));
    for (let i = 0; i < item.ring.length; i += step) {
      const d = haversineMeters(latNum, lonNum, item.ring[i][1], item.ring[i][0]);
      if (d < minDistManglar) minDistManglar = d;
    }
  }

  // 2. Verificar si cae dentro de un parche crítico de riesgo
  let enParcheRiesgo = false;
  let parcheInfo = null;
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

  // 3. Identificar sector oficial más cercano o contenedor
  let sectorMatch = null;
  let minSectorDist = Infinity;
  for (const s of data.sectores) {
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84;
    const insideBBox = lonNum >= minLon && lonNum <= maxLon && latNum >= minLat && latNum <= maxLat;
    const dCenter = haversineMeters(latNum, lonNum, s.centro_wgs84.lat, s.centro_wgs84.lon);
    const meta = ZONA_META[s.zona] || { id: `zona_${s.zona}`, nombre: s.sector, prioridad_base: 'MEDIA' };
    if (insideBBox) {
      sectorMatch = { ...meta, zona: s.zona, distancia_centro_m: Math.round(dCenter) };
      break;
    }
    if (dCenter < minSectorDist) {
      minSectorDist = dCenter;
      sectorMatch = { ...meta, zona: s.zona, distancia_centro_m: Math.round(dCenter) };
    }
  }

  const distM = Number.isFinite(minDistManglar) ? Math.round(minDistManglar) : null;
  const enAmortiguamiento = !dentroPoligono && distM !== null && distM <= 500;
  const fueraDeEcosistema = distM !== null && distM > 2000;

  let prioridad = 'MEDIA';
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
    sector_id: fueraDeEcosistema ? null : (sectorMatch ? sectorMatch.id : null),
    sector_cercano_id: sectorMatch ? sectorMatch.id : null,
    sector_nombre: sectorMatch ? sectorMatch.nombre : 'Atlántico',
    prioridad,
    confiabilidad_gps: confiabilidadGps
  };
}

module.exports = {
  validarUbicacion,
  resolveDatosDir,
  haversineMeters,
  ZONA_META
};
