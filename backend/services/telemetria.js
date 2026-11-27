const db = require('../db');

const SECTORES_COORDS = [
  { id: 'mallorquin', nombre: 'Mallorquín – Bocas de Ceniza', lat: 11.045, lon: -74.858 },
  { id: 'puerto_colombia', nombre: 'Puerto Colombia – Balboa – Puerto Velero', lat: 10.988, lon: -74.962 },
  { id: 'tubara_juan_acosta', nombre: 'Tubará – Juan de Acosta', lat: 10.892, lon: -75.048 },
  { id: 'totumo_galerazamba', nombre: 'Totumo – Astilleros – Galerazamba', lat: 10.756, lon: -75.211 }
];

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutos
let cacheData = null;
let cacheAt = 0;

function calcularEstres(cur, marine) {
  let score = 15;
  const temp = Number(cur.temperature_2m ?? 28);
  const hum = Number(cur.relative_humidity_2m ?? 75);
  const precip = Number(cur.precipitation ?? 0);
  const rad = Number(cur.direct_normal_irradiance ?? 0);
  const wave = Number(marine?.wave_height ?? 0);

  if (temp >= 34) score += 28;
  else if (temp >= 31) score += 16;

  if (hum <= 55) score += 20;
  else if (hum <= 68) score += 10;

  if (precip === 0 && rad >= 700) score += 25;
  else if (rad >= 500) score += 12;

  if (wave >= 2.0) score += 18;
  else if (wave >= 1.2) score += 8;

  score = Math.max(0, Math.min(100, Math.round(score)));
  const nivel = score >= 70 ? 'CRITICO' : score >= 45 ? 'ALERTA_TEMPRANA' : 'OPTIMO';
  return { indice_estres: score, nivel_alerta_clima: nivel };
}

async function fetchSectorLive(sec) {
  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${sec.lat}&longitude=${sec.lon}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,direct_normal_irradiance` +
    `&timezone=America%2FBogota`;

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${sec.lat}&longitude=${sec.lon}` +
    `&current=wave_height,wave_direction,wave_period,wind_wave_height&timezone=America%2FBogota`;

  const [wRes, mRes] = await Promise.allSettled([
    fetch(weatherUrl, { signal: AbortSignal.timeout(7000) }).then(r => r.json()),
    fetch(marineUrl, { signal: AbortSignal.timeout(7000) }).then(r => r.json())
  ]);

  const wCur = wRes.status === 'fulfilled' && wRes.value?.current ? wRes.value.current : {};
  const mCur = mRes.status === 'fulfilled' && mRes.value?.current ? mRes.value.current : {};

  const { indice_estres, nivel_alerta_clima } = calcularEstres(wCur, mCur);

  const record = {
    sector_id: sec.id,
    sector_nombre: sec.nombre,
    coordenadas: { lat: sec.lat, lon: sec.lon },
    actualizado_at: new Date().toISOString(),
    temperatura: wCur.temperature_2m ?? null,
    humedad: wCur.relative_humidity_2m ?? null,
    precipitacion: wCur.precipitation ?? null,
    presion_hpa: wCur.surface_pressure ?? null,
    viento: wCur.wind_speed_10m ?? null,
    radiacion: wCur.direct_normal_irradiance ?? null,
    oleaje: mCur.wave_height ?? null,
    oleaje_periodo_s: mCur.wave_period ?? null,
    oleaje_direccion: mCur.wave_direction ?? null,
    indice_estres,
    nivel_alerta_clima,
    fuente: 'Open-Meteo Weather + Marine API'
  };

  try {
    await db.saveTelemetria({ ...record, raw_json: { weather: wCur, marine: mCur } });
  } catch (e) {
    console.warn('[telemetria] No se pudo guardar en DB:', e.message);
  }
  return record;
}

async function getTelemetriaActual(forceRefresh = false) {
  if (!forceRefresh && cacheData && Date.now() - cacheAt < CACHE_TTL_MS) {
    return { ...cacheData, desde_cache: true };
  }
  const sectores = await Promise.all(SECTORES_COORDS.map(fetchSectorLive));
  cacheData = {
    actualizado_at: new Date().toISOString(),
    fuente: 'Open-Meteo Weather & Marine API (tiempo real)',
    sectores
  };
  cacheAt = Date.now();
  return { ...cacheData, desde_cache: false };
}

async function corroborarConClima(sectorId, categoria) {
  try {
    const tel = await getTelemetriaActual(false);
    const s = tel.sectores.find(x => x.sector_id === sectorId) || tel.sectores[0];
    if (!s) return null;
    const cat = String(categoria || '').toLowerCase();
    let coincide = false;
    let nota = `Condición actual en ${s.sector_nombre}: ${s.temperatura ?? '?'}°C, humedad ${s.humedad ?? '?'}%, precipitación ${s.precipitacion ?? 0} mm, oleaje ${s.oleaje ?? '?'} m.`;

    if ((cat.includes('quema') || cat.includes('incendio') || cat.includes('sequia')) && s.indice_estres >= 45) {
      coincide = true;
      nota = `Corroborado: alto estrés térmico/radiación (índice ${s.indice_estres}/100, ${s.temperatura}°C) propicio para ${categoria}.`;
    } else if ((cat.includes('taponamiento') || cat.includes('agua') || cat.includes('erosion')) && (s.oleaje >= 1.2 || s.precipitacion > 0)) {
      coincide = true;
      nota = `Corroborado: dinámica costera/hídrica activa (oleaje ${s.oleaje} m, precipitación ${s.precipitacion} mm).`;
    }

    return {
      sector_id: s.sector_id,
      temperatura: s.temperatura,
      humedad: s.humedad,
      precipitacion: s.precipitacion,
      oleaje: s.oleaje,
      indice_estres: s.indice_estres,
      coincide_anomalia_climatica: coincide,
      resumen: nota
    };
  } catch (e) {
    return { error: e.message };
  }
}

module.exports = {
  getTelemetriaActual,
  corroborarConClima,
  SECTORES_COORDS
};
