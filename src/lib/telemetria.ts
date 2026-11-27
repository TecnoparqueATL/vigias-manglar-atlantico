import { saveTelemetria } from './db';

export interface SectorCoord {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
}

export const SECTORES_COORDS: SectorCoord[] = [
  { id: 'mallorquin', nombre: 'Mallorquín – Bocas de Ceniza', lat: 11.045, lon: -74.858 },
  { id: 'puerto_colombia', nombre: 'Puerto Colombia – Balboa – Puerto Velero', lat: 10.988, lon: -74.962 },
  { id: 'tubara_juan_acosta', nombre: 'Tubará – Juan de Acosta', lat: 10.892, lon: -75.048 },
  { id: 'totumo_galerazamba', nombre: 'Totumo – Astilleros – Galerazamba', lat: 10.756, lon: -75.211 },
];

export interface TelemetriaSector {
  sector_id: string;
  sector_nombre: string;
  coordenadas: { lat: number; lon: number };
  actualizado_at: string;
  temperatura: number | null;
  humedad: number | null;
  precipitacion: number | null;
  presion_hpa: number | null;
  viento: number | null;
  radiacion: number | null;
  oleaje: number | null;
  oleaje_periodo_s: number | null;
  oleaje_direccion: number | null;
  indice_estres: number;
  nivel_alerta_clima: 'CRITICO' | 'ALERTA_TEMPRANA' | 'OPTIMO';
  fuente: string;
}

export interface TelemetriaResponse {
  actualizado_at: string;
  fuente: string;
  desde_cache: boolean;
  sectores: TelemetriaSector[];
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const globalForTel = globalThis as unknown as {
  __manglarTelCache?: { data: Omit<TelemetriaResponse, 'desde_cache'>; at: number };
};

function calcularEstres(
  cur: Record<string, unknown>,
  marine: Record<string, unknown>
): { indice_estres: number; nivel_alerta_clima: 'CRITICO' | 'ALERTA_TEMPRANA' | 'OPTIMO' } {
  let score = 15;
  const temp = Number(cur.temperature_2m ?? 28);
  const hum = Number(cur.relative_humidity_2m ?? 75);
  const precip = Number(cur.precipitation ?? 0);
  const rad = Number(cur.direct_normal_irradiance ?? 0);
  const wave = Number(marine.wave_height ?? 0);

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

const VC_KEY = process.env.VISUAL_CROSSING_KEY || 'HR9CTUZ2FGYPAQ6CMQT3NUD9J';

async function fetchSectorLive(sec: SectorCoord): Promise<TelemetriaSector> {
  const vcUrl = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${sec.lat},${sec.lon}?unitGroup=metric&key=${VC_KEY}&contentType=json`;

  const marineUrl =
    `https://marine-api.open-meteo.com/v1/marine?latitude=${sec.lat}&longitude=${sec.lon}` +
    `&current=wave_height,wave_direction,wave_period,wind_wave_height&timezone=America%2FBogota`;

  const openMeteoFallbackUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${sec.lat}&longitude=${sec.lon}` +
    `&current=temperature_2m,relative_humidity_2m,precipitation,surface_pressure,wind_speed_10m,direct_normal_irradiance` +
    `&timezone=America%2FBogota`;

  const [vcRes, mRes] = await Promise.allSettled([
    fetch(vcUrl, { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)),
    fetch(marineUrl, { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : null)),
  ]);

  let wCur: Record<string, unknown> = {};
  let fuenteClima = 'Visual Crossing Weather API (Estaciones SKBQ / Satélite)';

  if (vcRes.status === 'fulfilled' && vcRes.value?.currentConditions) {
    const cc = vcRes.value.currentConditions as Record<string, unknown>;
    wCur = {
      temperature_2m: cc.temp,
      relative_humidity_2m: cc.humidity,
      precipitation: cc.precip ?? 0,
      surface_pressure: cc.pressure,
      wind_speed_10m: cc.windspeed,
      direct_normal_irradiance: cc.solarradiation ?? 0,
      uvindex: cc.uvindex,
      conditions: cc.conditions,
    };
  } else {
    // Fallback a Open-Meteo
    try {
      const om = await fetch(openMeteoFallbackUrl, { signal: AbortSignal.timeout(6000) }).then((r) => r.json());
      if (om?.current) {
        wCur = om.current as Record<string, unknown>;
        fuenteClima = 'Open-Meteo Weather API (Fallback)';
      }
    } catch {
      // Ignorar fallback error
    }
  }

  const mCur =
    mRes.status === 'fulfilled' && mRes.value?.current
      ? (mRes.value.current as Record<string, unknown>)
      : {};

  const { indice_estres, nivel_alerta_clima } = calcularEstres(wCur, mCur);

  const record: TelemetriaSector = {
    sector_id: sec.id,
    sector_nombre: sec.nombre,
    coordenadas: { lat: sec.lat, lon: sec.lon },
    actualizado_at: new Date().toISOString(),
    temperatura: wCur.temperature_2m != null ? Number(wCur.temperature_2m) : null,
    humedad: wCur.relative_humidity_2m != null ? Number(wCur.relative_humidity_2m) : null,
    precipitacion: wCur.precipitation != null ? Number(wCur.precipitation) : null,
    presion_hpa: wCur.surface_pressure != null ? Number(wCur.surface_pressure) : null,
    viento: wCur.wind_speed_10m != null ? Number(wCur.wind_speed_10m) : null,
    radiacion: wCur.direct_normal_irradiance != null ? Number(wCur.direct_normal_irradiance) : null,
    oleaje: mCur.wave_height != null ? Number(mCur.wave_height) : null,
    oleaje_periodo_s: mCur.wave_period != null ? Number(mCur.wave_period) : null,
    oleaje_direccion: mCur.wave_direction != null ? Number(mCur.wave_direction) : null,
    indice_estres,
    nivel_alerta_clima,
    fuente: `${fuenteClima} + Open-Meteo Marine`,
  };

  try {
    await saveTelemetria({ ...record, raw_json: { weather: wCur, marine: mCur } });
  } catch {
    // persistencia no bloqueante
  }
  return record;
}

export async function getTelemetriaActual(forceRefresh = false): Promise<TelemetriaResponse> {
  const cached = globalForTel.__manglarTelCache;
  if (!forceRefresh && cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return { ...cached.data, desde_cache: true };
  }
  const sectores = await Promise.all(SECTORES_COORDS.map(fetchSectorLive));
  const data = {
    actualizado_at: new Date().toISOString(),
    fuente: 'Open-Meteo Weather & Marine API (tiempo real)',
    sectores,
  };
  globalForTel.__manglarTelCache = { data, at: Date.now() };
  return { ...data, desde_cache: false };
}

export async function corroborarConClima(
  sectorId: string | null,
  categoria: string
): Promise<Record<string, unknown> | null> {
  try {
    const tel = await getTelemetriaActual(false);
    const s = tel.sectores.find((x) => x.sector_id === sectorId) || tel.sectores[0];
    if (!s) return null;
    const cat = String(categoria || '').toLowerCase();
    let coincide = false;
    let nota = `Condición actual en ${s.sector_nombre}: ${s.temperatura ?? '?'} °C, humedad ${s.humedad ?? '?'} %, precipitación ${s.precipitacion ?? 0} mm, oleaje ${s.oleaje ?? '?'} m.`;

    if ((cat.includes('quema') || cat.includes('incendio') || cat.includes('sequia')) && s.indice_estres >= 45) {
      coincide = true;
      nota = `Corroborado: alto estrés térmico/radiación (índice ${s.indice_estres}/100, ${s.temperatura} °C) propicio para ${categoria}.`;
    } else if (
      (cat.includes('taponamiento') || cat.includes('agua') || cat.includes('erosion')) &&
      ((s.oleaje ?? 0) >= 1.2 || (s.precipitacion ?? 0) > 0)
    ) {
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
      resumen: nota,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
