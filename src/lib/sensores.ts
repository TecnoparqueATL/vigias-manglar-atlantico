import type { SensorIoT } from './types';

interface EstacionBase {
  id: string;
  codigo: string;
  nombre: string;
  sector_id: string;
  sector_nombre: string;
  lat: number;
  lon: number;
  profundidad_m: number;
  base_salinidad: number;
  base_temp: number;
  base_ph: number;
  base_cond: number;
  base_tds: number;
  base_oxigeno: number;
}

const ESTACIONES_MANGLAR: EstacionBase[] = [
  {
    id: 'sen-mal-01',
    codigo: 'VM-IOT-01',
    nombre: 'Bocas de Ceniza – Tajamar Occidental',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0452,
    lon: -74.8564,
    profundidad_m: 1.8,
    base_salinidad: 29.4,
    base_temp: 29.0,
    base_ph: 7.82,
    base_cond: 44.8,
    base_tds: 29100,
    base_oxigeno: 5.7,
  },
  {
    id: 'sen-mal-02',
    codigo: 'VM-IOT-02',
    nombre: 'Ecoparque Mallorquín – Caño de la Ahuyama',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0289,
    lon: -74.8712,
    profundidad_m: 1.2,
    base_salinidad: 24.6,
    base_temp: 29.4,
    base_ph: 7.62,
    base_cond: 38.2,
    base_tds: 24600,
    base_oxigeno: 5.1,
  },
  {
    id: 'sen-mal-03',
    codigo: 'VM-IOT-03',
    nombre: 'Ciénaga Central – Bosque de Mangle Rojo',
    sector_id: 'mallorquin',
    sector_nombre: 'Mallorquín – Bocas de Ceniza',
    lat: 11.0375,
    lon: -74.864,
    profundidad_m: 1.5,
    base_salinidad: 27.2,
    base_temp: 29.2,
    base_ph: 7.72,
    base_cond: 41.8,
    base_tds: 27100,
    base_oxigeno: 5.4,
  },
  {
    id: 'sen-pco-01',
    codigo: 'VM-IOT-04',
    nombre: 'Balboa – Estuario del Muelle',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.9892,
    lon: -74.958,
    profundidad_m: 1.4,
    base_salinidad: 30.8,
    base_temp: 28.8,
    base_ph: 7.88,
    base_cond: 46.5,
    base_tds: 30400,
    base_oxigeno: 6.0,
  },
  {
    id: 'sen-pco-02',
    codigo: 'VM-IOT-05',
    nombre: 'Puerto Velero – Laguna de Conexión Marina',
    sector_id: 'puerto_colombia',
    sector_nombre: 'Puerto Colombia – Balboa – Puerto Velero',
    lat: 10.9234,
    lon: -75.0345,
    profundidad_m: 2.1,
    base_salinidad: 31.6,
    base_temp: 28.6,
    base_ph: 7.95,
    base_cond: 47.8,
    base_tds: 31200,
    base_oxigeno: 6.2,
  },
  {
    id: 'sen-tub-01',
    codigo: 'VM-IOT-06',
    nombre: 'Ensenada Palmarito – Mangle Seco',
    sector_id: 'tubara_juan_acosta',
    sector_nombre: 'Tubará – Juan de Acosta',
    lat: 10.8912,
    lon: -75.0512,
    profundidad_m: 0.9,
    base_salinidad: 30.2,
    base_temp: 29.5,
    base_ph: 7.68,
    base_cond: 45.6,
    base_tds: 29800,
    base_oxigeno: 5.0,
  },
  {
    id: 'sen-tub-02',
    codigo: 'VM-IOT-07',
    nombre: 'Boca de Caño Chiquito – Juan de Acosta',
    sector_id: 'tubara_juan_acosta',
    sector_nombre: 'Tubará – Juan de Acosta',
    lat: 10.8423,
    lon: -75.1234,
    profundidad_m: 1.1,
    base_salinidad: 28.4,
    base_temp: 29.3,
    base_ph: 7.65,
    base_cond: 43.2,
    base_tds: 28300,
    base_oxigeno: 5.3,
  },
  {
    id: 'sen-tot-01',
    codigo: 'VM-IOT-08',
    nombre: 'Ciénaga del Totumo – Sector Isla los Cocos',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.7512,
    lon: -75.2289,
    profundidad_m: 1.6,
    base_salinidad: 22.8,
    base_temp: 29.6,
    base_ph: 7.78,
    base_cond: 35.4,
    base_tds: 23100,
    base_oxigeno: 5.5,
  },
  {
    id: 'sen-tot-02',
    codigo: 'VM-IOT-09',
    nombre: 'Salina de Galerazamba – Mangle Negro',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.789,
    lon: -75.2512,
    profundidad_m: 0.8,
    base_salinidad: 31.8,
    base_temp: 29.7,
    base_ph: 7.58,
    base_cond: 48.2,
    base_tds: 31500,
    base_oxigeno: 4.8,
  },
];

// PRNG determinístico por ventana de 10 segundos y estación (0..1)
function seededRand(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getSensoresSimulados(): SensorIoT[] {
  const now = new Date();
  const tick10s = Math.floor(now.getTime() / 10000);

  return ESTACIONES_MANGLAR.map((est, idx) => {
    const baseSeed = tick10s * 97 + (idx + 1) * 7919;
    const rAlert = seededRand(baseSeed);
    const rType = seededRand(baseSeed + 1);
    const rSal = (seededRand(baseSeed + 2) - 0.5) * 2; // -1..1
    const rTemp = (seededRand(baseSeed + 3) - 0.5) * 2;
    const rPh = (seededRand(baseSeed + 4) - 0.5) * 2;
    const rOd = (seededRand(baseSeed + 5) - 0.5) * 2;

    // Valores base dentro de rangos óptimos de manglar (60% de probabilidad)
    let salinidad = clamp(est.base_salinidad + rSal * 1.8, 19.5, 33.8);
    let temp = clamp(est.base_temp + rTemp * 0.6, 27.6, 30.2);
    let ph = clamp(est.base_ph + rPh * 0.14, 7.42, 8.12);
    let oxigeno = clamp(est.base_oxigeno + rOd * 0.45, 4.35, 6.65);

    let estado: 'OPTIMO' | 'ALERTA' | 'CRITICO' = 'OPTIMO';
    let estado_label = 'Parámetros óptimos de manglar';

    // 40% de probabilidad de variabilidad de alerta (28% ALERTA, 12% CRITICO)
    if (rAlert < 0.4) {
      const esCritico = rAlert < 0.12;
      if (rType < 0.34) {
        // Anomalía de Oxígeno Disuelto (hipoxia / anoxia)
        oxigeno = esCritico
          ? 1.85 + seededRand(baseSeed + 10) * 0.6
          : 2.7 + seededRand(baseSeed + 10) * 1.1;
        estado = esCritico ? 'CRITICO' : 'ALERTA';
        estado_label = esCritico
          ? 'Crítico: hipoxia severa (OD < 2.5 mg/L)'
          : 'Alerta: descenso de oxígeno disuelto (OD)';
      } else if (rType < 0.68) {
        // Anomalía de Salinidad
        salinidad = esCritico
          ? 40.4 + seededRand(baseSeed + 11) * 3.2
          : 36.4 + seededRand(baseSeed + 11) * 3.3;
        estado = esCritico ? 'CRITICO' : 'ALERTA';
        estado_label = esCritico
          ? 'Crítico: hipersalinidad letal para mangle rojo'
          : 'Alerta: salinidad elevada en estuario';
      } else if (rType < 0.86) {
        // Anomalía térmica
        temp = esCritico
          ? 31.6 + seededRand(baseSeed + 12) * 0.9
          : 30.7 + seededRand(baseSeed + 12) * 0.7;
        estado = esCritico ? 'CRITICO' : 'ALERTA';
        estado_label = esCritico
          ? 'Crítico: estrés térmico extremo en agua'
          : 'Alerta: temperatura del agua elevada';
      } else {
        // Anomalía de pH
        ph = esCritico
          ? 6.72 + seededRand(baseSeed + 13) * 0.25
          : 7.05 + seededRand(baseSeed + 13) * 0.22;
        estado = esCritico ? 'CRITICO' : 'ALERTA';
        estado_label = esCritico
          ? 'Crítico: acidificación / posible vertimiento'
          : 'Alerta: variación anómala de pH';
      }
    }

    const cond = Number((salinidad * 1.52 + rSal * 0.6).toFixed(1));
    const tds = Math.round(salinidad * 985 + rSal * 240);

    return {
      id: est.id,
      codigo: est.codigo,
      nombre: est.nombre,
      sector_id: est.sector_id,
      sector_nombre: est.sector_nombre,
      lat: est.lat,
      lon: est.lon,
      profundidad_m: est.profundidad_m,
      salinidad_ppt: Number(salinidad.toFixed(1)),
      temperatura_agua_c: Number(temp.toFixed(1)),
      ph: Number(ph.toFixed(2)),
      conductividad_ms_cm: cond,
      solidos_totales_disueltos_ppm: tds,
      oxigeno_disuelto_mg_l: Number(oxigeno.toFixed(2)),
      estado,
      estado_label,
      bateria_porcentaje: Math.round(88 + seededRand(baseSeed + 20) * 11),
      ultima_lectura: now.toISOString(),
    };
  });
}
