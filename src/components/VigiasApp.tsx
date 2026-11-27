'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowRight,
  Compass,
  Database,
  Layers,
  Leaf,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  Sprout,
  Trees,
} from 'lucide-react';
import {
  actualizarEstadoReporteLocal,
  listarReportesLocales,
} from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen } from '@/lib/types';
import FormularioReporte from './FormularioReporte';
import IndicadorConexion from './IndicadorConexion';
import TableroCRA from './TableroCRA';
import TelemetriaCards from './TelemetriaCards';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] w-full rounded-lg border border-[#e2e8e2] bg-[#f8faf8] grid place-items-center text-sm text-[#6b786e] mt-3">
      Cargando visor satelital...
    </div>
  ),
});

interface VigiasAppProps {
  sectoresIniciales: SectorResumen[];
  reglasIniciales: ReglasCRA | null;
  carbonoTotal: number;
}

interface ToastItem {
  id: number;
  msg: string;
  variant: 'ok' | 'warn' | 'err';
}

export default function VigiasApp({
  sectoresIniciales,
  reglasIniciales,
  carbonoTotal,
}: VigiasAppProps) {
  const [tab, setTab] = useState<'reportar' | 'mapa' | 'cra'>('reportar');
  const [reportes, setReportes] = useState<ReporteCiudadano[]>([]);
  const [manglarGeo, setManglarGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [riesgoGeo, setRiesgoGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [secoGeo, setSecoGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [cambiosGeo, setCambiosGeo] = useState<GeoJSON.GeoJsonObject | null>(null);
  const [sectorActivo, setSectorActivo] = useState<SectorResumen | null>(
    sectoresIniciales[0] || null
  );
  const [visibleLayers, setVisibleLayers] = useState({
    manglar: true,
    riesgo: true,
    seco: false,
    cambios: true,
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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

    if (navigator.onLine) {
      try {
        const res = await fetch('/hackaton/api/reportes');
        if (res.ok) {
          const json = (await res.json()) as {
            reportes?: Array<Record<string, unknown>>;
          };
          remotos = (json.reportes || []).map((r) => {
            const locId = String(r.radicado_local || r.id || '');
            return {
              local_id: locId,
              remote_id: r.id as string | number,
              created_at: String(r.timestamp_creacion || r.created_at || new Date().toISOString()),
              tipo: String(r.categoria || 'otro'),
              perfil: String(r.perfil_usuario || r.perfil || 'Comunidad'),
              descripcion: String(r.descripcion || ''),
              lat: Number(r.latitud ?? r.lat ?? 0),
              lon: Number(r.longitud ?? r.lon ?? 0),
              accuracy: Number(r.precision_gps ?? r.accuracy ?? 15),
              sector: String(r.sector_nombre || r.sector_id || r.sector || 'Atlántico'),
              prioridad: (String(r.prioridad || 'MEDIA').toUpperCase() as ReporteCiudadano['prioridad']),
              dentro_manglar: Boolean(r.dentro_poligono ?? r.dentro_manglar),
              confiabilidad_gps: (String(r.confiabilidad_gps || 'MEDIA').toUpperCase() as ReporteCiudadano['confiabilidad_gps']),
              foto_data_url: (r.foto_base64_o_path as string) || null,
              foto_hash: null,
              ia_confidence_score: Number(r.score_confianza ?? r.ia_confidence_score ?? 75),
              ia_detalle: String(r.motivo_ia || r.ia_detalle || 'Validado'),
              estado_cra: String(r.estado_expediente || r.estado || 'recibido'),
              sync_status: 'sincronizado',
            };
          });
        }
      } catch {
        // Fallback offline: mostrar solo locales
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
        const res = await fetch('/hackaton/api/reportes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(r),
        });
        if (res.ok) {
          await actualizarEstadoReporteLocal(r.local_id, { sync_status: 'sincronizado' });
        }
      } catch {
        // Permanece en IndexedDB si no hay red o endpoint aún
      }
    }
    await refrescarReportes();
  }, [refrescarReportes]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/hackaton/sw.js', { scope: '/hackaton/' })
        .catch(() => {});
    }

    refrescarReportes();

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
    ])
      .then(([m, r, s, c]) => {
        setManglarGeo(m);
        setRiesgoGeo(r);
        setSecoGeo(s);
        setCambiosGeo(c);
      })
      .catch(() => {});

    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/hackaton/api/eventos');
    const onNuevo = () => {
      notify('Nuevo reporte recibido en tiempo real.');
      refrescarReportes();
    };
    const onIa = () => {
      notify('Validación IA completada en un expediente.');
      refrescarReportes();
    };
    const onCambio = () => {
      notify('Estado de expediente actualizado.');
      refrescarReportes();
    };
    es.addEventListener('nuevo_reporte', onNuevo);
    es.addEventListener('reporte_validado_ia', onIa);
    es.addEventListener('cambio_estado', onCambio);

    return () => {
      es.close();
    };
  }, [refrescarReportes, notify]);

  const pendingCount = reportes.filter((r) => r.sync_status === 'pendiente').length;

  const jumpTo = (target: 'reportar' | 'mapa' | 'cra') => {
    setTab(target);
    document.getElementById('main-workspace')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      {/* Barra superior oscura estilo Green Nature */}
      <div className="bg-[#191612] text-[#d6dfd8] text-xs border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Leaf className="w-4 h-4 text-[#99d15e]" />
            ManglarHack Atlántico 2026 · C.R.A. &amp; Ciencia Ciudadana
          </span>
          <IndicadorConexion pendingCount={pendingCount} onSync={sincronizarPendientes} />
        </div>
      </div>

      {/* Header principal limpio */}
      <header className="bg-white border-b border-[#e2e8e2] sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <img
              src="/hackaton/icons/icon.svg"
              alt="Logo Vigías del Manglar"
              className="w-10 h-10"
            />
            <div>
              <h1 className="text-lg font-black tracking-wide text-[#253526] leading-tight">
                VIGÍAS DEL MANGLAR
              </h1>
              <p className="font-editorial text-xs italic text-[#6b786e]">
                Atlántico · Monitoreo en Tiempo Real
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-2 flex-wrap" role="tablist">
            {(
              [
                ['reportar', 'Reportar'],
                ['mapa', 'Mapa & Clima'],
                ['cra', 'Panel C.R.A.'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                onClick={() => setTab(key)}
                className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wider border-b-[3px] transition cursor-pointer ${
                  tab === key
                    ? 'text-[#4b9e55] border-[#4b9e55]'
                    : 'text-[#4a554c] border-transparent hover:text-[#4b9e55]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Hero Banner Green Nature con imagen real */}
      <section className="hero-manglar-bg text-white border-b-4 border-[#4b9e55]">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7">
            <span className="inline-block text-[11px] font-black tracking-[0.12em] text-[#99d15e] uppercase mb-1.5">
              C.R.A. ATLÁNTICO · PWA OFFLINE-FIRST
            </span>
            <h2 className="text-3xl sm:text-4xl font-black leading-tight mb-2.5">
              Protejamos los Manglares del Atlántico
            </h2>
            <p className="font-editorial text-sm text-[#dce6de] leading-relaxed max-w-2xl">
              Captura ciudadana georreferenciada con validación espacial en campo, telemetría
              ambiental en vivo y datos abiertos para la conservación.
            </p>
            <div className="flex flex-wrap gap-3 mt-5">
              <button
                type="button"
                onClick={() => jumpTo('reportar')}
                className="inline-flex items-center gap-2 bg-[#ecb338] hover:bg-[#d9a026] text-[#191612] font-bold text-xs uppercase tracking-wider px-4 py-2.5 rounded-md transition cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                Reportar Novedad
              </button>
              <button
                type="button"
                onClick={() => jumpTo('mapa')}
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white border border-white/40 font-bold text-xs uppercase tracking-wider px-4 py-2.5 rounded-md transition cursor-pointer"
              >
                <MapIcon className="w-4 h-4" />
                Ver Mapa &amp; Clima
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
              <Trees className="w-5 h-5 text-[#99d15e] mb-1" />
              <strong className="block text-lg font-black">774.8 ha</strong>
              <small className="text-xs text-[#cbd8ce]">Manglar Probable 2025</small>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
              <Compass className="w-5 h-5 text-[#99d15e] mb-1" />
              <strong className="block text-lg font-black">4 Sectores</strong>
              <small className="text-xs text-[#cbd8ce]">Zonificación C.R.A.</small>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-xl p-3.5">
              <Sprout className="w-5 h-5 text-[#99d15e] mb-1" />
              <strong className="block text-lg font-black">
                {carbonoTotal.toLocaleString('es-CO')} tC
              </strong>
              <small className="text-xs text-[#cbd8ce]">Stock Carbono Azul</small>
            </div>
            <div className="bg-[#4b9e55]/30 border border-[#99d15e]/45 rounded-xl p-3.5">
              <Database className="w-5 h-5 text-[#99d15e] mb-1" />
              <strong className="block text-lg font-black">100% Offline</strong>
              <small className="text-xs text-[#cbd8ce]">IndexedDB + GPS GNSS</small>
            </div>
          </div>
        </div>
      </section>

      {/* Área de trabajo principal */}
      <main id="main-workspace" className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
        {tab === 'reportar' && (
          <section className="space-y-6">
            <div className="border-l-4 border-[#4b9e55] pl-3.5">
              <h3 className="text-xl font-black text-[#253526]">Reporte Ciudadano en Campo</h3>
              <p className="text-sm text-[#6b786e]">
                Funciona sin conexión a internet dentro del manglar y sincroniza automáticamente al recuperar señal.
              </p>
            </div>

            <FormularioReporte
              sectores={sectoresIniciales}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              totalReportes={reportes.length}
              reportes={reportes}
              onSaved={async (rep) => {
                await refrescarReportes();
                if (navigator.onLine) {
                  await sincronizarPendientes();
                } else {
                  void rep;
                }
              }}
              onNotify={notify}
            />

            {/* Showcase visual estilo Green Nature */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <article className="bg-white border border-[#e2e8e2] rounded-xl overflow-hidden shadow-sm flex flex-col">
                <img
                  src="/hackaton/images/manglar-caribe.jpg"
                  alt="Manglar del Atlántico y fauna costera"
                  className="w-full h-52 object-cover"
                />
                <div className="p-5 flex flex-col gap-2 flex-1">
                  <span className="text-[11px] font-black tracking-wider text-[#4b9e55]">
                    ECOSISTEMAS ESTRATÉGICOS
                  </span>
                  <h4 className="text-base font-black text-[#253526]">
                    4 Sectores Prioritarios del Atlántico
                  </h4>
                  <p className="text-xs text-[#4a554c] leading-relaxed flex-1">
                    Desde Mallorquín y Bocas de Ceniza hasta Galerazamba: cada reporte se cruza en tiempo real con los polígonos oficiales de la C.R.A.
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpTo('mapa')}
                    className="self-start inline-flex items-center gap-1.5 bg-[#4b9e55] hover:bg-[#3ca348] text-white font-bold text-xs uppercase px-3.5 py-2 rounded-md cursor-pointer"
                  >
                    Explorar Mapa Satelital
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>

              <article className="bg-white border border-[#e2e8e2] rounded-xl overflow-hidden shadow-sm flex flex-col">
                <img
                  src="/hackaton/images/ciencia-ciudadana.jpg"
                  alt="Estudiantes y pescadores monitoreando el manglar"
                  className="w-full h-52 object-cover"
                />
                <div className="p-5 flex flex-col gap-2 flex-1">
                  <span className="text-[11px] font-black tracking-wider text-[#4b9e55]">
                    CIENCIA CIUDADANA · PRAE
                  </span>
                  <h4 className="text-base font-black text-[#253526]">
                    Pescadores, Colegios y Turistas en Red
                  </h4>
                  <p className="text-xs text-[#4a554c] leading-relaxed flex-1">
                    Reporta alertas o avistamientos positivos incluso sin señal móvil. Tus datos alimentan expedientes oficiales y datos abiertos.
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpTo('cra')}
                    className="self-start inline-flex items-center gap-1.5 border border-[#e2e8e2] hover:border-[#4b9e55] text-[#253526] font-bold text-xs uppercase px-3.5 py-2 rounded-md cursor-pointer"
                  >
                    Ver Panel C.R.A.
                    <ArrowRight className="w-3.5 h-3.5 text-[#4b9e55]" />
                  </button>
                </div>
              </article>
            </div>
          </section>
        )}

        {tab === 'mapa' && (
          <section className="space-y-5">
            <div className="border-l-4 border-[#4b9e55] pl-3.5">
              <h3 className="text-xl font-black text-[#253526]">
                Visor Satelital y Telemetría Ambiental
              </h3>
              <p className="text-sm text-[#6b786e]">
                Monitoreo histórico 2015–2026 de los 4 sectores del Atlántico y condiciones climáticas en vivo.
              </p>
            </div>

            <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3 border-b border-[#e2e8e2]">
                <div>
                  <h2 className="text-base font-black text-[#253526] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#4b9e55]" />
                    Capas Oficiales C.R.A.
                  </h2>
                  <p className="text-xs text-[#6b786e]">
                    Selecciona un sector para hacer zoom y consultar su clima actual.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sectoresIniciales.map((s) => (
                    <button
                      key={s.zona}
                      type="button"
                      onClick={() => setSectorActivo(s)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        sectorActivo?.zona === s.zona
                          ? 'bg-[#4b9e55] text-white border-[#4b9e55]'
                          : 'bg-[#f8faf8] text-[#242424] border-[#e2e8e2] hover:border-[#4b9e55]'
                      }`}
                    >
                      {s.sector.split('–')[0].trim()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs font-bold text-[#4a554c]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.manglar}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, manglar: e.target.checked }))
                    }
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
                  Manglar probable 2025
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.riesgo}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, riesgo: e.target.checked }))
                    }
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                  Parches en riesgo
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.seco}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, seco: e.target.checked }))
                    }
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                  Sequía 2026
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.cambios}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, cambios: e.target.checked }))
                    }
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
                  Cambios confirmados
                </label>
              </div>

              <MapaManglar
                mode="main"
                sectorActivo={sectorActivo}
                manglarGeo={manglarGeo}
                riesgoGeo={riesgoGeo}
                secoGeo={secoGeo}
                cambiosGeo={cambiosGeo}
                visibleLayers={visibleLayers}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <TelemetriaCards sector={sectorActivo} />

              <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
                <h3 className="text-base font-black text-[#253526] mb-2">Métricas del Sector</h3>
                {sectorActivo ? (
                  <div className="text-xs text-[#4a554c] space-y-1.5 leading-relaxed">
                    <div className="font-bold text-[#253526]">{sectorActivo.sector}</div>
                    <div>
                      Manglar referencia: <b>{sectorActivo.referencia_ha} ha</b> (segura:{' '}
                      {sectorActivo.segura_ha} ha)
                    </div>
                    <div>
                      Pérdida acumulada:{' '}
                      <b className="text-red-700">{sectorActivo.perdida_ha} ha</b> · Ganancia:{' '}
                      <b className="text-emerald-700">{sectorActivo.ganancia_ha} ha</b>
                    </div>
                    <div>
                      Altura dosel mediana: <b>{sectorActivo.altura_mediana_m} m</b> (p90:{' '}
                      {sectorActivo.altura_p90_m} m)
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
                <h3 className="text-base font-black text-[#253526] flex items-center gap-1.5 mb-2">
                  <ShieldCheck className="w-4 h-4 text-[#4b9e55]" />
                  Carbono Azul &amp; Plan de Manejo
                </h3>
                <div className="text-xs text-[#4a554c] space-y-1.5 leading-relaxed">
                  <div>
                    Stock total estimado: <b>{carbonoTotal.toLocaleString('es-CO')} tC</b>
                  </div>
                  <div>
                    Plan de Manejo C.R.A.: <b>19,834 ha</b> (5,199 polígonos)
                  </div>
                  <div>
                    Validación modelo: <b>325 puntos</b> de campo
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'cra' && (
          <section className="space-y-5">
            <div className="border-l-4 border-[#4b9e55] pl-3.5">
              <h3 className="text-xl font-black text-[#253526]">
                Panel Institucional C.R.A. &amp; Datos Abiertos
              </h3>
              <p className="text-sm text-[#6b786e]">
                Seguimiento de expedientes ciudadanos, priorización y descarga en formatos estándar.
              </p>
            </div>
            <TableroCRA
              reportes={reportes}
              reglasCra={reglasIniciales}
              onRefresh={refrescarReportes}
              onNotify={notify}
            />
          </section>
        )}
      </main>

      {/* Footer oscuro estilo Green Nature */}
      <footer className="bg-[#191612] text-[#b8c4bb] border-t-4 border-[#4b9e55] text-xs">
        <div className="max-w-7xl mx-auto px-4 py-5 flex items-center justify-between flex-wrap gap-3">
          <div>
            <strong className="text-white block">Vigías del Manglar · Atlántico 2026</strong>
            <p>Prototipo PWA Offline-First para la Corporación Autónoma Regional del Atlántico (C.R.A.).</p>
          </div>
          <span>Datos base: C.R.A. (2015–2026) · Open-Meteo · OpenStreetMap</span>
        </div>
      </footer>

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-50" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`bg-[#191612] text-white px-4 py-2.5 rounded-lg text-xs font-bold shadow-lg border-l-4 max-w-xs ${
              t.variant === 'warn'
                ? 'border-l-[#ecb338]'
                : t.variant === 'err'
                ? 'border-l-red-500'
                : 'border-l-[#4b9e55]'
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </>
  );
}
