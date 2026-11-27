export interface SectorResumen {
  zona: number;
  sector: string;
  referencia_ha: number;
  segura_ha: number;
  media_ha: number;
  intermedia_ha: number;
  alta_coincide_ha: number;
  probable_coincide_ha: number;
  probable_coincide2_ha: number;
  perdida_ha: number;
  ganancia_ha: number;
  altura_mediana_m: number;
  altura_p90_m: number;
  bbox_wgs84: [number, number, number, number];
  centro_wgs84: { lon: number; lat: number };
}

export interface EvaluacionEspacial {
  sector: string;
  zona_id: number | null;
  distancia_sector_km: number;
  dentro_manglar: boolean;
  en_parche_riesgo: boolean;
  parche_info: Record<string, unknown> | null;
  prioridad: 'ALTA' | 'MEDIA' | 'REVISION' | 'FUERA_DE_ZONA';
  etiqueta_zona: string;
  confiabilidad_gps: 'ALTA' | 'MEDIA' | 'BAJA';
  fuera_de_rango: boolean;
  prioridad_cra?: string | null;
  accion_conservacion?: string | null;
  unidad_hidrografica?: string | null;
  escenario_cra?: string | null;
  accion_regional_cra?: string | null;
}

export interface ReporteCiudadano {
  local_id: string;
  remote_id?: string | number;
  created_at: string;
  tipo: string;
  perfil: string;
  descripcion: string;
  lat: number;
  lon: number;
  accuracy: number;
  sector: string;
  prioridad: 'ALTA' | 'MEDIA' | 'REVISION' | 'FUERA_DE_ZONA';
  dentro_manglar: boolean;
  confiabilidad_gps: 'ALTA' | 'MEDIA' | 'BAJA';
  foto_data_url: string | null;
  fotos?: string[];
  video_data_url?: string | null;
  audio_transcript?: string;
  foto_hash: string | null;
  ia_confidence_score: number;
  ia_detalle: string;
  ia_es_spam?: boolean | null;
  ia_coincide_reporte?: boolean | null;
  ia_tipo_amenaza?: string | null;
  contacto_privado?: string | null;
  nombre_actor?: string | null;
  estado_cra: string;
  sync_status: 'pendiente' | 'sincronizado';
}

export interface TelemetriaSector {
  temp: number | string;
  wind: number | string;
  rain: number | string;
  wave: number | string;
  humidity?: number | string;
  source: string;
}

export interface ReglasCRA {
  estados_flujo_cra?: string[];
  listas_chequeo_res_1263_2018?: Record<string, string[]>;
}

export interface SensorIoT {
  id: string;
  codigo: string;
  nombre: string;
  sector_id: string;
  sector_nombre: string;
  lat: number;
  lon: number;
  profundidad_m: number;
  salinidad_ppt: number;
  temperatura_agua_c: number;
  ph: number;
  conductividad_ms_cm: number;
  oxigeno_disuelto_mg_l: number;
  solidos_totales_disueltos_ppm: number;
  estado: 'OPTIMO' | 'ALERTA' | 'CRITICO';
  estado_label: string;
  bateria_porcentaje: number;
  ultima_lectura: string;
}
