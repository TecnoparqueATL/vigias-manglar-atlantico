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
    base_salinidad: 32.4,
    base_temp: 29.2,
    base_ph: 7.85,
    base_cond: 48.2,
    base_tds: 31200,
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
    base_salinidad: 24.8,
    base_temp: 29.8,
    base_ph: 7.42,
    base_cond: 38.6,
    base_tds: 24800,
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
    base_salinidad: 27.6,
    base_temp: 29.5,
    base_ph: 7.7,
    base_cond: 42.4,
    base_tds: 27400,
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
    base_salinidad: 34.1,
    base_temp: 28.9,
    base_ph: 7.95,
    base_cond: 51.2,
    base_tds: 33100,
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
    base_salinidad: 35.8,
    base_temp: 28.6,
    base_ph: 8.12,
    base_cond: 53.4,
    base_tds: 34500,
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
    base_salinidad: 37.2,
    base_temp: 30.5,
    base_ph: 7.35,
    base_cond: 55.8,
    base_tds: 36200,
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
    base_salinidad: 29.5,
    base_temp: 30.1,
    base_ph: 7.55,
    base_cond: 45.1,
    base_tds: 29200,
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
    base_salinidad: 19.8,
    base_temp: 30.8,
    base_ph: 7.82,
    base_cond: 31.4,
    base_tds: 20400,
  },
  {
    id: 'sen-tot-02',
    codigo: 'VM-IOT-09',
    nombre: 'Salina de Galerazamba – Mangle Negro Hipersalino',
    sector_id: 'totumo_galerazamba',
    sector_nombre: 'Totumo – Astilleros – Galerazamba',
    lat: 10.789,
    lon: -75.2512,
    profundidad_m: 0.8,
    base_salinidad: 42.5,
    base_temp: 31.2,
    base_ph: 7.15,
    base_cond: 62.4,
    base_tds: 41200,
  },
];

export function getSensoresSimulados(): SensorIoT[] {
  const now = new Date();
  const minuteFrac = (now.getMinutes() * 60 + now.getSeconds()) / 3600;
  const osc = Math.sin(minuteFrac * Math.PI * 2);

  return ESTACIONES_MANGLAR.map((est) => {
    // Fluctuaciones dinámicas realistas
    const salinidad = Number((est.base_salinidad + osc * 0.8).toFixed(1));
    const temp = Number((est.base_temp + osc * 0.4).toFixed(1));
    const ph = Number((est.base_ph + osc * 0.08).toFixed(2));
    const cond = Number((est.base_cond + osc * 1.1).toFixed(1));
    const tds = Math.round(est.base_tds + osc * 650);

    // Evaluación de estado biológico para manglares
    let estado: 'OPTIMO' | 'ALERTA' | 'CRITICO' = 'OPTIMO';
    let estado_label = 'Parámetros óptimos de manglar';

    if (salinidad > 40 || ph < 7.0 || temp > 31.5) {
      estado = 'CRITICO';
      estado_label = 'Hipersalinidad / Estrés térmico crítico';
    } else if (salinidad > 36 || ph < 7.3 || temp > 30.6) {
      estado = 'ALERTA';
      estado_label = 'Alerta moderada por salinidad elevada';
    }

    return {
      id: est.id,
      codigo: est.codigo,
      nombre: est.nombre,
      sector_id: est.sector_id,
      sector_nombre: est.sector_nombre,
      lat: est.lat,
      lon: est.lon,
      profundidad_m: est.profundidad_m,
      salinidad_ppt: salinidad,
      temperatura_agua_c: temp,
      ph,
      conductividad_ms_cm: cond,
      solidos_totales_disueltos_ppm: tds,
      estado,
      estado_label,
      bateria_porcentaje: Math.round(92 + (osc + 1) * 3),
      ultima_lectura: now.toISOString(),
    };
  });
}
