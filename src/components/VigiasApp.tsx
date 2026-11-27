'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowRight,
  Compass,
  Database,
  Layers,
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
    <div className="h-[440px] w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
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
        // Fallback offline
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
        // Permanece en IndexedDB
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

    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/hackaton/api/eventos');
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
      {/* Barra superior en mangle-negro (#10293a) con vigia-logo-oscuro.svg */}
      <header className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] border-b border-white/10 sticky top-0 z-[1100]">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <img
              src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
              alt="Vigía Manglar — Ciencia ciudadana · Atlántico"
              className="h-10 sm:h-11 w-auto"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <nav className="flex items-center gap-1.5" role="tablist">
              {(
                [
                  ['reportar', 'Reportar'],
                  ['mapa', 'Mapa'],
                  ['cra', 'Panel C.R.A.'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  onClick={() => setTab(key)}
                  className={`min-h-[40px] px-3.5 rounded-[12px] text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    tab === key
                      ? 'bg-[var(--cienaga)] text-[var(--mangle-negro)]'
                      : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            <IndicadorConexion pendingCount={pendingCount} onSync={sincronizarPendientes} />
          </div>
        </div>
      </header>

      {/* Hero Portada Vigía Manglar */}
      <section className="hero-brand-bg text-[var(--mangle-blanco)] border-b-4 border-[var(--cienaga)]">
        <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7">
            <span className="etiqueta inline-block text-[var(--cienaga)] uppercase mb-2">
              Ciencia ciudadana · Atlántico
            </span>
            <h1 className="titulo-portada text-white mb-3">
              Lo que ves en el manglar, cuéntalo aquí
            </h1>
            <p className="cuerpo text-[var(--mangle-blanco)]/90 max-w-2xl">
              Toma la foto, marca el lugar y envía el reporte aunque no tengas internet. La C.R.A.
              recibe cada alerta validada con coordenadas exactas.
            </p>
            <div className="flex flex-wrap gap-3 mt-5">
              <button
                type="button"
                onClick={() => jumpTo('reportar')}
                className="min-h-[48px] inline-flex items-center gap-2 bg-[var(--cienaga)] hover:opacity-95 text-[var(--mangle-negro)] font-bold text-sm px-5 rounded-[12px] transition cursor-pointer"
                style={{ boxShadow: 'var(--sombra-hoja)' }}
              >
                <MapPin className="w-5 h-5" strokeWidth={2} />
                Reportar ahora
              </button>
              <button
                type="button"
                onClick={() => jumpTo('mapa')}
                className="min-h-[48px] inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white border border-white/35 font-bold text-sm px-5 rounded-[12px] transition cursor-pointer"
              >
                <MapIcon className="w-5 h-5" strokeWidth={2} />
                Ver mapa del Atlántico
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="bg-white/10 border border-white/15 rounded-[12px] p-4">
              <Trees className="w-5 h-5 text-[var(--zaragoza)] mb-1" strokeWidth={2} />
              <strong className="titulo-2 block text-white">774.8 ha</strong>
              <small className="cuerpo-chico text-[var(--mangle-blanco)]/80">
                Manglar probable 2025
              </small>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-[12px] p-4">
              <Compass className="w-5 h-5 text-[var(--cienaga)] mb-1" strokeWidth={2} />
              <strong className="titulo-2 block text-white">4 sectores</strong>
              <small className="cuerpo-chico text-[var(--mangle-blanco)]/80">
                Zonificación C.R.A.
              </small>
            </div>
            <div className="bg-white/10 border border-white/15 rounded-[12px] p-4">
              <Sprout className="w-5 h-5 text-[var(--sol-caribe)] mb-1" strokeWidth={2} />
              <strong className="titulo-2 block text-white">
                {carbonoTotal.toLocaleString('es-CO')} tC
              </strong>
              <small className="cuerpo-chico text-[var(--mangle-blanco)]/80">
                Carbono azul
              </small>
            </div>
            <div className="bg-[var(--cienaga)]/20 border border-[var(--cienaga)]/45 rounded-[12px] p-4">
              <Database className="w-5 h-5 text-[var(--cienaga)] mb-1" strokeWidth={2} />
              <strong className="titulo-2 block text-white">Sin internet</strong>
              <small className="cuerpo-chico text-[var(--mangle-blanco)]/85">
                Guardado local + GPS
              </small>
            </div>
          </div>
        </div>
      </section>

      {/* Contenido principal */}
      <main id="main-workspace" className="max-w-7xl w-full mx-auto px-4 py-8 flex-1">
        {tab === 'reportar' && (
          <section className="space-y-8">
            <div className="border-l-4 border-[var(--acento)] pl-4">
              <h2 className="titulo-1 text-[var(--tinta)]">Reporta lo que ves en el manglar</h2>
              <p className="cuerpo-chico text-[var(--tinta-suave)]">
                Una acción por paso. Funciona sin internet y sincroniza al volver la señal.
              </p>
            </div>

            <FormularioReporte
              sectores={sectoresIniciales}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              totalReportes={reportes.length}
              reportes={reportes}
              onSaved={async () => {
                await refrescarReportes();
                if (navigator.onLine) {
                  await sincronizarPendientes();
                }
              }}
              onNotify={notify}
            />

            {/* Tarjetas 4:3 con logo blanco sobre foto según Manual de Marca */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <article className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] max-h-60 w-full overflow-hidden">
                  <img
                    src="/hackaton/images/manglar-caribe.jpg"
                    alt="Manglar del Atlántico"
                    className="w-full h-full object-cover"
                  />
                  <img
                    src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
                    alt=""
                    className="w-8 h-8 absolute top-3 right-3"
                  />
                </div>
                <div className="p-4 flex flex-col gap-2 flex-1">
                  <span className="etiqueta text-[var(--acento)] uppercase">
                    4 sectores del Atlántico
                  </span>
                  <h3 className="titulo-2 text-[var(--tinta)]">
                    Cruce espacial con polígonos C.R.A.
                  </h3>
                  <p className="cuerpo-chico text-[var(--tinta-suave)] flex-1">
                    Desde Mallorquín hasta Galerazamba: cada reporte ubica el sector y el nivel de
                    prioridad de conservación.
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpTo('mapa')}
                    className="min-h-[48px] self-start inline-flex items-center gap-2 bg-[var(--acento)] text-[var(--sobre-acento)] font-bold text-sm px-4 rounded-[12px] cursor-pointer"
                  >
                    Explorar mapa
                    <ArrowRight className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>
              </article>

              <article className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] overflow-hidden flex flex-col">
                <div className="relative aspect-[4/3] max-h-60 w-full overflow-hidden">
                  <img
                    src="/hackaton/images/ciencia-ciudadana.jpg"
                    alt="Guardianes del manglar"
                    className="w-full h-full object-cover"
                  />
                  <img
                    src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
                    alt=""
                    className="w-8 h-8 absolute top-3 right-3"
                  />
                </div>
                <div className="p-4 flex flex-col gap-2 flex-1">
                  <span className="etiqueta text-[var(--acento)] uppercase">
                    Red de guardianes
                  </span>
                  <h3 className="titulo-2 text-[var(--tinta)]">
                    Pescadores, colegios y turistas
                  </h3>
                  <p className="cuerpo-chico text-[var(--tinta-suave)] flex-1">
                    Cada reporte suma a los expedientes de la C.R.A. y se publica en formatos abiertos
                    GeoJSON y CSV.
                  </p>
                  <button
                    type="button"
                    onClick={() => jumpTo('cra')}
                    className="min-h-[48px] self-start inline-flex items-center gap-2 border border-[var(--borde)] hover:border-[var(--acento)] text-[var(--tinta)] font-bold text-sm px-4 rounded-[12px] cursor-pointer"
                  >
                    Abrir panel C.R.A.
                    <ArrowRight className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
                  </button>
                </div>
              </article>
            </div>
          </section>
        )}

        {tab === 'mapa' && (
          <section className="space-y-6">
            <div className="border-l-4 border-[var(--acento)] pl-4">
              <h2 className="titulo-1 text-[var(--tinta)]">Mapa y clima del Atlántico</h2>
              <p className="cuerpo-chico text-[var(--tinta-suave)]">
                Capas satelitales 2015–2026 de los 4 sectores y condiciones en vivo.
              </p>
            </div>

            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--borde)]">
                <h3 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
                  Capas oficiales C.R.A.
                </h3>
                <div className="flex flex-wrap gap-2">
                  {sectoresIniciales.map((s) => (
                    <button
                      key={s.zona}
                      type="button"
                      onClick={() => setSectorActivo(s)}
                      className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                        sectorActivo?.zona === s.zona
                          ? 'bg-[var(--acento)] text-[var(--sobre-acento)] border-[var(--acento)]'
                          : 'bg-[var(--fondo)] text-[var(--tinta)] border-[var(--borde)]'
                      }`}
                    >
                      {s.sector.split('–')[0].trim()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 cuerpo-chico font-bold text-[var(--tinta)]">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.manglar}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, manglar: e.target.checked }))
                    }
                  />
                  <span className="w-3 h-3 rounded-full bg-[#3da57a] inline-block" />
                  Manglar probable 2025
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.riesgo}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, riesgo: e.target.checked }))
                    }
                  />
                  <span className="w-3 h-3 rounded-full bg-[#d9534a] inline-block" />
                  Amenazas activas
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.seco}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, seco: e.target.checked }))
                    }
                  />
                  <span className="w-3 h-3 rounded-full bg-[#f2b84b] inline-block" />
                  Sequía 2026
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.cambios}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, cambios: e.target.checked }))
                    }
                  />
                  <span className="w-3 h-3 rounded-full bg-[#3ccbbe] inline-block" />
                  Cambios confirmados
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visibleLayers.prioridades}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, prioridades: e.target.checked }))
                    }
                  />
                  <span className="w-3 h-3 rounded-full bg-[#b8382f] inline-block" />
                  Prioridades de Conservación C.R.A.
                </label>
              </div>

              <MapaManglar
                mode="main"
                sectorActivo={sectorActivo}
                manglarGeo={manglarGeo}
                riesgoGeo={riesgoGeo}
                secoGeo={secoGeo}
                cambiosGeo={cambiosGeo}
                prioridadesGeo={prioridadesGeo}
                reportes={reportes}
                visibleLayers={visibleLayers}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <TelemetriaCards sector={sectorActivo} />

              <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
                <h3 className="titulo-2 text-[var(--tinta)] mb-2">Métricas del sector</h3>
                {sectorActivo ? (
                  <div className="cuerpo-chico text-[var(--tinta-suave)] space-y-1.5">
                    <div className="font-bold text-[var(--tinta)]">{sectorActivo.sector}</div>
                    <div>
                      Manglar referencia: <b>{sectorActivo.referencia_ha} ha</b> (segura:{' '}
                      {sectorActivo.segura_ha} ha)
                    </div>
                    <div>
                      Pérdida acumulada:{' '}
                      <b className="text-[var(--prioridad-alta)]">{sectorActivo.perdida_ha} ha</b>{' '}
                      · Ganancia:{' '}
                      <b className="text-[var(--prioridad-baja)]">{sectorActivo.ganancia_ha} ha</b>
                    </div>
                    <div>
                      Altura dosel mediana: <b>{sectorActivo.altura_mediana_m} m</b> (p90:{' '}
                      {sectorActivo.altura_p90_m} m)
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
                <h3 className="titulo-2 text-[var(--tinta)] flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
                  Carbono azul
                </h3>
                <div className="cuerpo-chico text-[var(--tinta-suave)] space-y-1.5">
                  <div>
                    Stock estimado: <b>{carbonoTotal.toLocaleString('es-CO')} tC</b>
                  </div>
                  <div>
                    Plan de Manejo C.R.A.: <b>19,834 ha</b> (5,199 polígonos)
                  </div>
                  <div>
                    Validación campo: <b>325 puntos</b>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'cra' && (
          <section className="space-y-6">
            <div className="border-l-4 border-[var(--acento)] pl-4">
              <h2 className="titulo-1 text-[var(--tinta)]">Panel de control C.R.A.</h2>
              <p className="cuerpo-chico text-[var(--tinta-suave)]">
                Seguimiento de expedientes ciudadanos, validación y descarga de datos abiertos.
              </p>
            </div>
            <TableroCRA
              reportes={reportes}
              reglasCra={reglasIniciales}
              sectores={sectoresIniciales}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              onRefresh={refrescarReportes}
              onNotify={notify}
            />
          </section>
        )}
      </main>

      {/* Botón flotante «Reportar» en móvil con sombra-hoja */}
      {tab !== 'reportar' && (
        <button
          type="button"
          onClick={() => jumpTo('reportar')}
          className="fixed bottom-5 left-5 z-40 min-h-[48px] inline-flex items-center gap-2 bg-[var(--acento)] text-[var(--sobre-acento)] font-bold text-sm px-5 rounded-full cursor-pointer"
          style={{ boxShadow: 'var(--sombra-hoja)' }}
        >
          <MapPin className="w-5 h-5" strokeWidth={2} />
          Reportar
        </button>
      )}

      {/* Footer en mangle-negro */}
      <footer className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)]/80 border-t-4 border-[var(--cienaga)]">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between flex-wrap gap-4">
          <img
            src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
            alt="Vigía Manglar"
            className="h-9 w-auto"
          />
          <span className="cuerpo-chico">
            Datos C.R.A. (2015–2026) · Open-Meteo · OpenStreetMap
          </span>
        </div>
      </footer>

      {/* Toasts */}
      <div className="fixed bottom-5 right-5 flex flex-col gap-2 z-50" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] px-4 py-3 rounded-[12px] cuerpo-chico font-bold border-l-4 max-w-xs ${
              t.variant === 'warn'
                ? 'border-l-[var(--sol-caribe)]'
                : t.variant === 'err'
                ? 'border-l-[var(--mangle-rojo)]'
                : 'border-l-[var(--cienaga)]'
            }`}
            style={{ boxShadow: 'var(--sombra-hoja)' }}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </>
  );
}
