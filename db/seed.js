require('dotenv').config();
const fs = require('fs');
const path = require('path');
const db = require('../backend/db');

const ZONA_TO_SLUG = {
  1: 'mallorquin',
  2: 'puerto_colombia',
  3: 'tubara_juan_acosta',
  4: 'totumo_galerazamba'
};

function resolveDatosDir() {
  const candidates = [
    process.env.DATOS_CRA_DIR,
    path.join(__dirname, '..', 'datos', 'cra'),
    path.join(__dirname, '..', 'datos', 'procesados'),
    '/home/gemini/recursos-cra/procesados'
  ].filter(Boolean);
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'sectores_resumen.json'))) return dir;
  }
  throw new Error('No se encontró sectores_resumen.json en datos/cra ni en /home/gemini/recursos-cra/procesados');
}

function riesgoTexto(val) {
  if (val >= 0.42) return 'alto';
  if (val >= 0.35) return 'medio';
  return 'bajo';
}

async function seed() {
  await db.init();
  const datosDir = resolveDatosDir();
  console.log('[seed] Usando datos desde:', datosDir, '| Modo DB:', db.getMode());

  const sectores = JSON.parse(fs.readFileSync(path.join(datosDir, 'sectores_resumen.json'), 'utf8'));
  const carbonoPlan = JSON.parse(fs.readFileSync(path.join(datosDir, 'carbono_plan_validacion.json'), 'utf8'));
  const parchesGeo = JSON.parse(fs.readFileSync(path.join(datosDir, 'parches_riesgo.geojson'), 'utf8'));

  const riesgoByZona = new Map((carbonoPlan.riesgo_sectores || []).map(r => [r.zona, r]));
  const carbByZona = new Map(((carbonoPlan.carbono_azul && carbonoPlan.carbono_azul.sect) || []).map(c => [Number(c.k), c]));

  for (const s of sectores) {
    const slug = ZONA_TO_SLUG[s.zona] || `zona_${s.zona}`;
    const r = riesgoByZona.get(s.zona) || {};
    const c = carbByZona.get(s.zona) || {};
    const [minLon, minLat, maxLon, maxLat] = s.bbox_wgs84;
    const bboxPolygon = {
      type: 'Polygon',
      coordinates: [[
        [minLon, minLat], [maxLon, minLat], [maxLon, maxLat], [minLon, maxLat], [minLon, minLat]
      ]]
    };

    await db.upsertSector({
      id: slug,
      zona_numero: s.zona,
      nombre: s.sector,
      hectareas: s.referencia_ha,
      hectareas_segura: s.segura_ha,
      hectareas_perdida: s.perdida_ha,
      hectareas_ganancia: s.ganancia_ha,
      altura_mediana_m: s.altura_mediana_m,
      carbono_tc: c.tC || null,
      nivel_riesgo: riesgoTexto(r.riesgo_medio || 0.35),
      riesgo_indice: r.riesgo_medio || null,
      centro_lat: s.centro_wgs84.lat,
      centro_lon: s.centro_wgs84.lon,
      bbox_geojson: s.bbox_wgs84,
      poligono_geojson: bboxPolygon
    });
  }

  let parchesCount = 0;
  for (const feat of parchesGeo.features || []) {
    const p = feat.properties || {};
    const slug = ZONA_TO_SLUG[p.z] || 'mallorquin';
    await db.upsertParcheRiesgo({
      parche_codigo: p.id || (parchesCount + 1),
      sector_id: slug,
      nombre: p.n || `Parche ${parchesCount + 1}`,
      hectareas: p.ha || 0,
      indice_riesgo: p.r || 0,
      amenaza: p.a || 0,
      vulnerabilidad: p.v || 0,
      causa_principal: p.p || 'presión antrópica',
      poligono_geojson: feat.geometry
    });
    parchesCount++;
  }

  console.log(`[seed] Completado: ${sectores.length} sectores y ${parchesCount} parches de riesgo cargados.`);
  await db.close();
}

if (require.main === module) {
  seed().catch(err => {
    console.error('[seed] Error:', err);
    process.exit(1);
  });
}

module.exports = { seed, ZONA_TO_SLUG, resolveDatosDir };
