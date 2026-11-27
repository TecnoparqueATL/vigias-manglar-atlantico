'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  actualizarEstadoReporteLocal,
  listarReportesLocales,
} from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen } from '@/lib/types';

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
  sincronizarPendientes: () => Promise<void>;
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

export function AppProvider({ children, sectoresIniciales }: AppProviderProps) {
  const [reportes, setReportes] = useState<ReporteCiudadano[]>([]);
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
    }, 3600);
  }, []);

  const refrescarReportes = useCallback(async () => {
    const locales = await listarReportesLocales();
    let remotos: ReporteCiudadano[] = [];

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/hackaton/api/reportes');
        if (res.ok) {
          const json = (await res.json()) as {
            reportes?: Array<Record<string, unknown>>;
          };
          remotos = (json.reportes || []).map((r) => {
            const locId = String(r.radicado_local || r.client_uuid || r.id || '');
            return {
              local_id: locId,
              remote_id: r.id as string | number,
              created_at: String(r.timestamp_creacion || r.created_at || new Date().toISOString()),
              tipo: String(r.categoria || 'otro'),
              perfil: String(r.perfil_actor || r.perfil_usuario || r.perfil || 'Comunidad'),
              descripcion: String(r.descripcion || ''),
              lat: Number(r.latitud ?? r.lat ?? 0),
              lon: Number(r.longitud ?? r.lon ?? 0),
              accuracy: Number(r.precision_gps ?? r.accuracy ?? 15),
              sector: String(r.sector_nombre || r.sector_id || r.sector || 'Atlántico'),
              prioridad: String(r.prioridad || 'MEDIA').toUpperCase() as ReporteCiudadano['prioridad'],
              dentro_manglar: Boolean(r.dentro_poligono ?? r.dentro_manglar),
              confiabilidad_gps: String(
                r.confiabilidad_gps || 'MEDIA'
              ).toUpperCase() as ReporteCiudadano['confiabilidad_gps'],
              foto_data_url: (r.foto_base64_o_path as string) || null,
              foto_hash: (r.foto_hash as string) || null,
              ia_confidence_score: Number(r.ia_score_confianza ?? r.score_confianza ?? 75),
              ia_detalle: String(r.ia_motivo || r.motivo_ia || 'Validado'),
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
    const combinados = [...pendientesLocales, ...remotos].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    setReportes(combinados);
  }, []);

  const sincronizarPendientes = useCallback(async () => {
    const locales = await listarReportesLocales();
    const pendientes = locales.filter((r) => r.sync_status === 'pendiente');
    for (const r of pendientes) {
      try {
        const payload = {
          radicado_local: r.local_id,
          fecha_hora_local: r.created_at,
          ubicacion: {
            latitud: r.lat,
            longitud: r.lon,
            precision_metros: r.accuracy,
          },
          categoria: r.tipo,
          descripcion: r.descripcion,
          foto_base64: r.foto_data_url,
          perfil_usuario: {
            tipo: r.perfil,
          },
        };
        const res = await fetch('/hackaton/api/reportes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          await actualizarEstadoReporteLocal(r.local_id, { sync_status: 'sincronizado' });
        }
      } catch {
        // Permanece en IndexedDB
      }
    }
    await refrescarReportes();
  }, [refrescarReportes]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/hackaton/sw.js', { scope: '/hackaton/' })
        .catch(() => {});
    }

    refrescarReportes();

    const onOnline = () => {
      sincronizarPendientes();
    };
    window.addEventListener('online', onOnline);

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
