'use client';

import useSWR from 'swr';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  contarReportesPendientes,
  listarReportesLocales,
  sincronizarReportesPendientes,
} from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen } from '@/lib/types';

const SECTOR_SLUG_TO_NOMBRE: Record<string, string> = {
  mallorquin: 'Mallorquín – Bocas de Ceniza',
  puerto_colombia: 'Puerto Colombia – Balboa – Puerto Velero',
  tubara_juan_acosta: 'Tubará – Juan de Acosta',
  totumo_galerazamba: 'Totumo – Astilleros – Galerazamba',
};

export interface ToastItem {
  id: number;
  msg: string;
  variant: 'ok' | 'warn' | 'err';
}

interface AppState {
  reportes: ReporteCiudadano[];
  manglarGeo: GeoJSON.GeoJsonObject | null;
  riesgoGeo: GeoJSON.GeoJsonObject | null;
  secoGeo: GeoJSON.GeoJsonObject | null;
  cambiosGeo: GeoJSON.GeoJsonObject | null;
  prioridadesGeo: GeoJSON.GeoJsonObject | null;
  sectorActivo: SectorResumen | null;
  visibleLayers: {
    manglar: boolean;
    riesgo: boolean;
    seco: boolean;
    cambios: boolean;
    prioridades: boolean;
  };
  toasts: ToastItem[];
  pendingCount: number;
  notify: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
  refrescarReportes: () => Promise<void>;
  sincronizarPendientes: () => Promise<number>;
  setSectorActivo: (s: SectorResumen | null) => void;
  setVisibleLayers: (
    fn: (prev: AppState['visibleLayers']) => AppState['visibleLayers']
  ) => void;
}

const AppCtx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

interface AppProviderProps {
  children: React.ReactNode;
  sectoresIniciales: SectorResumen[];
  reglasIniciales: ReglasCRA | null;
  carbonoTotal: number;
}

export function AppProvider({
  children,
  sectoresIniciales,
}: AppProviderProps) {
  const [manglarGeo, setManglarGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [riesgoGeo, setRiesgoGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [secoGeo, setSecoGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [cambiosGeo, setCambiosGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [prioridadesGeo, setPrioridadesGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [sectorActivo, setSectorActivo] = useState<SectorResumen | null>(
    sectoresIniciales[0] || null
  );
  const [visibleLayers, setVisibleLayers] = useState({
    manglar: true,
    riesgo: true,
    seco: false,
    cambios: true,
    prioridades: true,
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const initialized = useRef(false);

  const notify = useCallback((msg: string, variant: 'ok' | 'warn' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const fetchReportesCombinados = useCallback(async (): Promise<ReporteCiudadano[]> => {
    let locales: ReporteCiudadano[] = [];
    try { locales = await listarReportesLocales(); } catch { locales = []; }
    let remotos: ReporteCiudadano[] = [];

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/hackaton/api/reportes', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const items = Array.isArray(data)
            ? data
            : Array.isArray(data.reportes)
              ? data.reportes
              : [];
          remotos = items.map((r: Record<string, unknown>) => {
            const rawFoto =
              r.foto_base64_o_path && r.foto_base64_o_path !== 'false' && r.foto_base64_o_path !== 'null'
                ? String(r.foto_base64_o_path)
                : null;
            let fotosList: string[] | undefined = undefined;
            if (Array.isArray(r.fotos)) {
              fotosList = r.fotos as string[];
            } else if (typeof r.fotos === 'string' && r.fotos.startsWith('[')) {
              try {
                fotosList = JSON.parse(r.fotos);
              } catch {
                // Ignore parse error
              }
            } else if (rawFoto) {
              fotosList = [rawFoto];
            }

            const rawVideo =
              r.video_data_url && r.video_data_url !== 'false' && r.video_data_url !== 'null'
                ? String(r.video_data_url)
                : null;

            const sectorSlug = String(r.sector_id || '');
            const sectorNombre =
              SECTOR_SLUG_TO_NOMBRE[sectorSlug] ||
              String(r.sector_nombre || r.sector_id || r.sector || 'Atlántico');

            return {
              local_id: String(r.client_uuid || r.radicado_local || r.id),
              remote_id: r.id ? String(r.id) : undefined,
              created_at: String(
                r.creado_offline_at || r.fecha_hora_local || r.creado_at || r.timestamp_creacion || new Date().toISOString()
              ),
              tipo: String(r.categoria || r.tipo || 'Alerta'),
              perfil: String(r.perfil_actor || r.perfil_usuario || r.perfil || 'Comunidad'),
              descripcion: String(r.descripcion || ''),
              lat: Number(r.latitud ?? r.lat ?? 0),
              lon: Number(r.longitud ?? r.lon ?? 0),
              accuracy: Number(r.precision_gps ?? r.accuracy ?? 15),
              sector: sectorNombre,
              prioridad: String(r.prioridad || 'MEDIA').toUpperCase() as ReporteCiudadano['prioridad'],
              dentro_manglar: Boolean(r.dentro_poligono ?? r.dentro_manglar),
              confiabilidad_gps: String(
                r.confiabilidad_gps || 'MEDIA'
              ).toUpperCase() as ReporteCiudadano['confiabilidad_gps'],
              foto_data_url: rawFoto || (fotosList && fotosList[0]) || null,
              fotos: fotosList,
              video_data_url: rawVideo,
              audio_transcript: r.audio_transcript ? String(r.audio_transcript) : undefined,
              foto_hash: (r.foto_hash as string) || null,
              ia_confidence_score: Number(r.ia_score_confianza ?? r.score_confianza ?? 75),
              ia_detalle: String(r.ia_motivo || r.motivo_ia || 'Sin análisis IA registrado aún.'),
              ia_es_spam: typeof r.ia_es_spam === 'boolean' ? r.ia_es_spam : null,
              ia_coincide_reporte: typeof r.ia_coincide_reporte === 'boolean' ? r.ia_coincide_reporte : null,
              ia_tipo_amenaza: r.ia_tipo_amenaza ? String(r.ia_tipo_amenaza) : null,
              contacto_privado: r.contacto_privado ? String(r.contacto_privado) : null,
              nombre_actor: r.nombre_actor ? String(r.nombre_actor) : null,
              estado_cra: String(r.estado_expediente || r.estado || 'recibido'),
              sync_status: 'sincronizado',
            };
          });
        }
      } catch {
        // Offline fallback
      }
    }

    const remoteIds = new Set(remotos.map((r) => r.local_id));
    const pendientesLocales = locales.filter(
      (l) => l.sync_status === 'pendiente' && !remoteIds.has(l.local_id)
    );
    return [...pendientesLocales, ...remotos].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, []);

  const { data: reportes = [], mutate: mutateReportes } = useSWR<ReporteCiudadano[]>(
    'reportes-combinados',
    fetchReportesCombinados,
    {
      refreshInterval: 5000,
      revalidateOnFocus: true,
      revalidateOnReconnect: true,
      dedupingInterval: 1500,
      keepPreviousData: true,
    }
  );

  const refrescarReportes = useCallback(async () => {
    await mutateReportes();
  }, [mutateReportes]);

  const sincronizarPendientes = useCallback(async () => {
    const totalSincronizados = await sincronizarReportesPendientes();
    if (totalSincronizados > 0) {
      notify(`Conexión recuperada: se sincronizaron ${totalSincronizados} reporte(s) con la C.R.A.`, 'ok');
    }
    await refrescarReportes();
    return totalSincronizados;
  }, [refrescarReportes, notify]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/hackaton/sw.js', { scope: '/hackaton/' })
        .catch(() => {});
    }

    refrescarReportes();

    const onOnline = async () => {
      notify('Conexión a internet restablecida. Sincronizando reportes pendientes...', 'ok');
      await sincronizarPendientes();
    };
    window.addEventListener('online', onOnline);

    // Verificación periódica en segundo plano cada 8 segundos (sincroniza pendientes y actualiza lista)
    const timerSync = setInterval(() => {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        contarReportesPendientes().then((count) => {
          if (count > 0) {
            sincronizarPendientes();
          }
        });
      }
    }, 8000);

    Promise.all([
      fetch('/hackaton/datos/procesados/manglar_probable_2025.geojson').then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/hackaton/datos/procesados/parches_riesgo.geojson').then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/hackaton/datos/procesados/parches_seco_2026.geojson').then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/hackaton/datos/procesados/cambios_confirmados.geojson').then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('/hackaton/datos/procesados/prioridades_conservacion_manglar.geojson').then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([m, r, s, c, p]) => {
        setManglarGeo(m);
        setRiesgoGeo(r);
        setSecoGeo(s);
        setCambiosGeo(c);
        setPrioridadesGeo(p);
      })
      .catch(() => {});

    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      es = new EventSource('/hackaton/api/eventos');
      const onNuevo = () => {
        notify('Nuevo reporte recibido.');
        refrescarReportes();
      };
      const onIa = () => {
        notify('Validación IA completada.');
        refrescarReportes();
      };
      const onCambio = () => {
        notify('Estado de expediente actualizado.');
        refrescarReportes();
      };
      es.addEventListener('nuevo_reporte', onNuevo);
      es.addEventListener('reporte_validado_ia', onIa);
      es.addEventListener('cambio_estado', onCambio);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(timerSync);
      if (es) es.close();
    };
  }, [refrescarReportes, sincronizarPendientes, notify]);

  const pendingCount = reportes.filter((r) => r.sync_status === 'pendiente').length;

  return (
    <AppCtx.Provider
      value={{
        reportes,
        manglarGeo,
        riesgoGeo,
        secoGeo,
        cambiosGeo,
        prioridadesGeo,
        sectorActivo,
        visibleLayers,
        toasts,
        pendingCount,
        notify,
        refrescarReportes,
        sincronizarPendientes,
        setSectorActivo,
        setVisibleLayers,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}
