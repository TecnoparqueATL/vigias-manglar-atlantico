'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Database,
  Droplets,
  Layers,
  Map as MapIcon,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sprout,
  Thermometer,
  Trees,
  Waves,
  Zap,
} from 'lucide-react';
import {
  actualizarEstadoReporteLocal,
  listarReportesLocales,
} from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen, SensorIoT } from '@/lib/types';
import FormularioReporte from './FormularioReporte';
import IndicadorConexion from './IndicadorConexion';
import TableroCRA from './TableroCRA';
import TelemetriaCards from './TelemetriaCards';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] w-full rounded-[14px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      <div className="flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-[var(--acento)]" />
        <span>Cargando visor cartográfico satelital...</span>
      </div>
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
  const [tab, setTab] = useState<'reportar' | 'mapa' | 'sensores' | 'cra'>('reportar');
  const [reportes, setReportes] = useState<ReporteCiudadano[]>([]);
  const [sensores, setSensores] = useState<SensorIoT[]>([]);
  const [sensoresCargando, setSensoresCargando] = useState(false);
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
    sensores: true,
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
    try {
      const locales = await listarReportesLocales();
      try {
        const res = await fetch('/hackaton/api/reportes');
        if (res.ok) {
          const remotos = await res.json();
          const remotosNormalizados: ReporteCiudadano[] = (remotos || []).map(
            (r: Record<string, unknown>) => ({
              local_id: String(r.id || r.local_id || Math.random()),
              remote_id: r.id ? String(r.id) : undefined,
              created_at: String(r.created_at || new Date().toISOString()),
              tipo: String(r.tipo || 'Alerta'),
              perfil: String(r.perfil || 'Comunidad'),
              descripcion: String(r.descripcion || ''),
              lat: Number(r.lat) || 10.98,
              lon: Number(r.lon) || -74.96,
              accuracy: Number(r.accuracy) || 10,
              sector: String(r.sector || 'Atlántico'),
              prioridad: (r.prioridad as 'ALTA' | 'MEDIA' | 'REVISION') || 'MEDIA',
              dentro_manglar: Boolean(r.dentro_manglar),
              confiabilidad_gps:
                (r.confiabilidad_gps as 'ALTA' | 'MEDIA' | 'BAJA') || 'MEDIA',
              foto_data_url: r.foto_url ? String(r.foto_url) : null,
              foto_hash: r.foto_hash ? String(r.foto_hash) : null,
              ia_confidence_score: Number(r.ia_score) || 0.85,
              ia_detalle: String(r.ia_detalle || ''),
              estado_cra: String(r.estado_cra || 'PENDIENTE_REVISION'),
              sync_status: 'sincronizado',
            })
          );

          const mapa = new Map<string, ReporteCiudadano>();
          locales.forEach((l) => mapa.set(l.local_id, l));
          remotosNormalizados.forEach((r) => {
            mapa.set(r.local_id, r);
          });
          setReportes(Array.from(mapa.values()));
          return;
        }
      } catch {
        // Red fuera de línea, mantener locales
      }
      setReportes(locales);
    } catch {
      notify('Modo fuera de línea: cargando reportes almacenados en tu dispositivo', 'warn');
    }
  }, [notify]);

  const cargarSensores = useCallback(async () => {
    setSensoresCargando(true);
    try {
      const res = await fetch('/hackaton/api/sensores');
      if (res.ok) {
        const data = await res.json();
        setSensores(data.sensores || []);
      }
    } catch {
      // Silencioso o mantener existentes
    } finally {
      setSensoresCargando(false);
    }
  }, []);

  useEffect(() => {
    refrescarReportes();
    cargarSensores();

    // Actualización periódica de telemetría IoT cada 45 segundos
    const timer = setInterval(() => {
      cargarSensores();
    }, 45000);

    return () => clearInterval(timer);
  }, [refrescarReportes, cargarSensores]);

  // Carga diferida de capas GeoJSON
  useEffect(() => {
    fetch('/hackaton/datos/procesados/manglar_atlantico_disuelto.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setManglarGeo(g))
      .catch(() => null);

    fetch('/hackaton/datos/procesados/parches_alto_riesgo_perdida.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setRiesgoGeo(g))
      .catch(() => null);

    fetch('/hackaton/datos/procesados/manglar_seco_2026.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setSecoGeo(g))
      .catch(() => null);

    fetch('/hackaton/datos/procesados/cambios_cobertura_2015_2026.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setCambiosGeo(g))
      .catch(() => null);

    fetch('/hackaton/datos/procesados/prioridades_conservacion_manglar.geojson')
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => g && setPrioridadesGeo(g))
      .catch(() => null);
  }, []);

  const jumpTo = (dest: 'reportar' | 'mapa' | 'sensores' | 'cra') => {
    setTab(dest);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Header Institucional Unificado con Manual de Marca Vigía Manglar */}
      <header className="bg-[var(--mangle-negro)] border-b-2 border-[var(--cienaga)] text-[var(--mangle-blanco)] sticky top-0 z-40 shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 sm:py-3 flex items-center justify-between gap-2">
          {/* Logo y Marca Oficial */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <img
              src="/hackaton/brand/logos/vigia-simbolo.svg"
              alt="Símbolo Vigía Manglar"
              className="h-8 w-8 sm:h-9 sm:w-9 flex-shrink-0"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-heading font-black tracking-tight text-base sm:text-lg text-white">
                  Vigía Manglar
                </span>
                <span className="hidden sm:inline-block text-[10px] bg-[var(--acento)]/20 text-[var(--cienaga)] px-2 py-0.5 rounded-full font-mono font-semibold border border-[var(--acento)]/30">
                  C.R.A. · 2026
                </span>
              </div>
              <p className="hidden md:block text-[11px] text-[var(--mangle-blanco)]/70">
                Monitoreo satelital participativo y telemetría de manglares del Atlántico
              </p>
            </div>
          </div>

          {/* Navegación Desktop y Estado de Red */}
          <div className="flex items-center gap-2 sm:gap-3">
            <IndicadorConexion onSyncComplete={refrescarReportes} onNotify={notify} />

            <nav className="hidden md:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10">
              <button
                type="button"
                onClick={() => setTab('reportar')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === 'reportar'
                    ? 'bg-[var(--acento)] text-white shadow-sm'
                    : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Camera className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Reportar</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('mapa')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === 'mapa'
                    ? 'bg-[var(--acento)] text-white shadow-sm'
                    : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Mapa Satelital</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('sensores')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === 'sensores'
                    ? 'bg-[var(--acento)] text-white shadow-sm'
                    : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Radio className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Sensores IoT</span>
                <span className="w-2 h-2 rounded-full bg-[var(--cienaga)] animate-pulse" />
              </button>
              <button
                type="button"
                onClick={() => setTab('cra')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  tab === 'cra'
                    ? 'bg-[var(--acento)] text-white shadow-sm'
                    : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Panel C.R.A.</span>
              </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Contenido Principal con padding inferior extra en móvil para la barra de navegación */}
      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-6 pb-20 md:pb-8">
        {/* Banner de Impacto y Resumen del Sector Seleccionado */}
        <section className="bg-gradient-to-r from-[var(--mangle-negro)] to-[#16382c] text-white rounded-[16px] p-4 sm:p-5 shadow-sm border border-emerald-900/40">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Trees className="w-4 h-4 text-[var(--cienaga)]" />
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--cienaga)]">
                  Red Hidrobiológica & Guardianes del Atlántico
                </span>
              </div>
              <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white">
                Vigilancia Comunitaria e IoT de Ecosistemas de Manglar
              </h1>
              <p className="text-xs sm:text-sm text-emerald-100/80 mt-1 max-w-2xl">
                Monitoreo satelital Sentinel-2 (2015–2026), telemetría en tiempo real de salinidad y calidad de agua, y alertas tempranas C.R.A.
              </p>
            </div>

            {/* Selector de Cuenca / Sector */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <label htmlFor="sector-selector" className="text-xs text-white/70 font-semibold sr-only sm:not-sr-only">
                Sector:
              </label>
              <select
                id="sector-selector"
                value={sectorActivo?.zona ?? 1}
                onChange={(e) => {
                  const z = Number(e.target.value);
                  const sel = sectoresIniciales.find((s) => s.zona === z) || null;
                  setSectorActivo(sel);
                }}
                className="bg-black/40 border border-emerald-500/30 text-white text-xs sm:text-sm rounded-xl px-3 py-2 font-medium focus:outline-none focus:ring-2 focus:ring-[var(--cienaga)]"
              >
                {sectoresIniciales.map((s) => (
                  <option key={s.zona} value={s.zona} className="bg-slate-900 text-white">
                    {s.sector} ({s.referencia_ha} ha)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* VISTA 1: FORMULARIO DE REPORTE CIUDADANO (OPTIMIZADO PARA MÓVIL) */}
        {tab === 'reportar' && (
          <section className="space-y-4">
            <div className="border-l-4 border-[var(--acento)] pl-3 sm:pl-4">
              <h2 className="titulo-1 text-[var(--tinta)] text-xl sm:text-2xl">
                Reportar Hallazgo en Terreno
              </h2>
              <p className="cuerpo-chico text-[var(--tinta-suave)] text-xs sm:text-sm">
                Diseñado para operar en campo bajo baja conectividad. Captura de 1 toque, GPS automático y clasificación inteligente.
              </p>
            </div>

            <FormularioReporte
              sectores={sectoresIniciales}
              reglasCra={reglasIniciales}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              onReporteCreado={() => {
                refrescarReportes();
                notify('¡Reporte guardado con éxito! Se sincronizará automáticamente.', 'ok');
              }}
              onNotify={notify}
            />
          </section>
        )}

        {/* VISTA 2: VISOR CARTOGRÁFICO SATELITAL Y CAPAS C.R.A. */}
        {tab === 'mapa' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-l-4 border-[var(--acento)] pl-3 sm:pl-4">
              <div>
                <h2 className="titulo-1 text-[var(--tinta)] text-xl sm:text-2xl">
                  Visor Cartográfico y Telemetría
                </h2>
                <p className="cuerpo-chico text-[var(--tinta-suave)] text-xs sm:text-sm">
                  Capas oficiales C.R.A., cobertura satelital histórica, balizas telemétricas y reportes ciudadanos.
                </p>
              </div>

              {/* Botón rápido para ir a ver detalle de sensores */}
              <button
                type="button"
                onClick={() => setTab('sensores')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--acento)] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition self-start sm:self-auto"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Ver tabla de telemetría IoT ({sensores.length} estaciones)</span>
              </button>
            </div>

            {/* Controles de Capas Activas */}
            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[14px] p-3 sm:p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-[var(--borde)]">
                <span className="text-xs font-bold text-[var(--tinta)] uppercase tracking-wide flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[var(--acento)]" />
                  Capas Activas en el Mapa:
                </span>
                <span className="text-[11px] text-[var(--tinta-suave)]">
                  {reportes.length} reportes · {sensores.length} sensores activos
                </span>
              </div>

              <div className="flex flex-wrap gap-2 sm:gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.sensores}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, sensores: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3ccbbe] inline-block animate-pulse" />
                  <span className="font-semibold text-slate-800">Sensores IoT</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.manglar}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, manglar: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3da57a] inline-block" />
                  <span>Manglar 2026</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.riesgo}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, riesgo: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#d9534a] inline-block" />
                  <span>Riesgo Alto</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.seco}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, seco: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f2b84b] inline-block" />
                  <span>Sequía 2026</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.cambios}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, cambios: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3ccbbe] inline-block" />
                  <span>Cambios Cobertura</span>
                </label>

                <label className="inline-flex items-center gap-1.5 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 shadow-xs hover:border-slate-300">
                  <input
                    type="checkbox"
                    checked={visibleLayers.prioridades}
                    onChange={(e) =>
                      setVisibleLayers((v) => ({ ...v, prioridades: e.target.checked }))
                    }
                    className="accent-[var(--acento)] rounded"
                  />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#b8382f] inline-block" />
                  <span>Prioridades C.R.A. (KMZ)</span>
                </label>
              </div>

              {/* Mapa Interactivo */}
              <MapaManglar
                mode="main"
                sectorActivo={sectorActivo}
                manglarGeo={manglarGeo}
                riesgoGeo={riesgoGeo}
                secoGeo={secoGeo}
                cambiosGeo={cambiosGeo}
                prioridadesGeo={prioridadesGeo}
                reportes={reportes}
                sensores={sensores}
                visibleLayers={visibleLayers}
              />
            </div>

            {/* Tarjetas de Telemetría Climatológica y del Sector */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <TelemetriaCards sector={sectorActivo} />

              <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[14px] p-4 shadow-sm">
                <h3 className="titulo-2 text-[var(--tinta)] mb-2 text-base flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[var(--acento)]" />
                  <span>Métricas del Sector</span>
                </h3>
                {sectorActivo ? (
                  <div className="cuerpo-chico text-[var(--tinta-suave)] space-y-1.5 text-xs">
                    <div className="font-bold text-[var(--tinta)] text-sm">{sectorActivo.sector}</div>
                    <div className="flex justify-between border-b border-slate-100 pb-1">
                      <span>Manglar referencia:</span>
                      <strong className="text-slate-800">{sectorActivo.referencia_ha} ha</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-1">
                      <span>Área segura:</span>
                      <strong className="text-slate-800">{sectorActivo.segura_ha} ha</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-1">
                      <span>Pérdida acumulada:</span>
                      <strong className="text-[var(--prioridad-alta)] font-bold">{sectorActivo.perdida_ha} ha</strong>
                    </div>
                    <div className="flex justify-between border-b border-slate-100 pb-1">
                      <span>Ganancia / Regeneración:</span>
                      <strong className="text-[var(--prioridad-baja)] font-bold">{sectorActivo.ganancia_ha} ha</strong>
                    </div>
                    <div className="flex justify-between pt-0.5">
                      <span>Altura dosel (mediana/p90):</span>
                      <strong className="text-slate-800">
                        {sectorActivo.altura_mediana_m}m / {sectorActivo.altura_p90_m}m
                      </strong>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[14px] p-4 shadow-sm">
                <h3 className="titulo-2 text-[var(--tinta)] flex items-center gap-2 mb-2 text-base">
                  <ShieldCheck className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
                  <span>Carbono Azul Atlántico</span>
                </h3>
                <div className="cuerpo-chico text-[var(--tinta-suave)] space-y-2 text-xs">
                  <div className="bg-emerald-50 text-emerald-950 p-2.5 rounded-lg border border-emerald-100">
                    <span className="text-[10px] uppercase font-bold text-emerald-700 block">Stock Estimado</span>
                    <strong className="text-base text-emerald-900 font-bold">
                      {carbonoTotal.toLocaleString('es-CO')} tC
                    </strong>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-1">
                    <span>Plan de Manejo C.R.A.:</span>
                    <strong className="text-slate-800">19,834 ha</strong>
                  </div>
                  <div className="flex justify-between border-b border-slate-100 pb-1">
                    <span>Polígonos oficiales:</span>
                    <strong className="text-slate-800">9,689 polígonos</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Puntos de validación:</span>
                    <strong className="text-slate-800">325 estaciones</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* VISTA 3: SENSORES IOT FICTICIOS EN TIEMPO REAL (TELEMETRÍA SIMULADA) */}
        {tab === 'sensores' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-4 border-[var(--acento)] pl-3 sm:pl-4">
              <div>
                <h2 className="titulo-1 text-[var(--tinta)] text-xl sm:text-2xl flex items-center gap-2">
                  <Radio className="w-5 h-5 text-[var(--acento)]" />
                  <span>Red Telemétrica de Sensores IoT</span>
                </h2>
                <p className="cuerpo-chico text-[var(--tinta-suave)] text-xs sm:text-sm">
                  Monitoreo continuo de calidad del agua: salinidad, temperatura, pH, conductividad, sólidos disueltos y oxígeno disuelto (OD).
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={cargarSensores}
                  disabled={sensoresCargando}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--superficie)] border border-[var(--borde)] text-xs font-semibold text-[var(--tinta)] hover:bg-slate-50 transition shadow-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${sensoresCargando ? 'animate-spin' : ''}`} />
                  <span>Actualizar lectura</span>
                </button>
                <button
                  type="button"
                  onClick={() => jumpTo('mapa')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--acento)] text-white text-xs font-semibold hover:bg-emerald-800 transition shadow-xs"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Ver en el mapa</span>
                </button>
              </div>
            </div>

            {/* Resumen General de Parámetros Hidrológicos */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
                  <Waves className="w-3.5 h-3.5 text-cyan-600" />
                  <span>Salinidad</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {sensores.length > 0
                    ? (sensores.reduce((a, b) => a + b.salinidad_ppt, 0) / sensores.length).toFixed(1)
                    : '--'}{' '}
                  <span className="text-xs font-normal text-slate-500">ppt</span>
                </div>
                <span className="text-[10px] text-slate-400">Rango estuarino: 15–38 ppt</span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
                  <Thermometer className="w-3.5 h-3.5 text-amber-600" />
                  <span>Temp. Agua</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {sensores.length > 0
                    ? (sensores.reduce((a, b) => a + b.temperatura_agua_c, 0) / sensores.length).toFixed(1)
                    : '--'}{' '}
                  <span className="text-xs font-normal text-slate-500">°C</span>
                </div>
                <span className="text-[10px] text-slate-400">Rango óptimo: 26–32 °C</span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
                  <Droplets className="w-3.5 h-3.5 text-emerald-600" />
                  <span>pH Promedio</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {sensores.length > 0
                    ? (sensores.reduce((a, b) => a + b.ph, 0) / sensores.length).toFixed(2)
                    : '--'}
                </div>
                <span className="text-[10px] text-slate-400">Rango ecológico: 7.0–8.3</span>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
                  <Zap className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Conductividad</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {sensores.length > 0
                    ? (sensores.reduce((a, b) => a + b.conductividad_ms_cm, 0) / sensores.length).toFixed(1)
                    : '--'}{' '}
                  <span className="text-xs font-normal text-slate-500">mS/cm</span>
                </div>
                <span className="text-[10px] text-slate-400">Agua salobre / marina</span>
              </div>

              <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-xl p-3 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
                  <Activity className="w-3.5 h-3.5 text-purple-600" />
                  <span>Sólidos (TDS)</span>
                </div>
                <div className="text-lg font-black text-slate-900">
                  {sensores.length > 0
                    ? Math.round(
                        sensores.reduce((a, b) => a + b.solidos_totales_disueltos_ppm, 0) /
                          sensores.length
                      ).toLocaleString('es-CO')
                    : '--'}{' '}
                  <span className="text-xs font-normal text-slate-500">ppm</span>
                </div>
                <span className="text-[10px] text-slate-400">Turbidez y disolución</span>
              </div>
            </div>

            {/* Listado de Estaciones Telemétricas */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {sensores.map((s) => (
                <div
                  key={s.id}
                  className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    {/* Header de Estación */}
                    <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5 mb-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          <h3 className="font-bold text-slate-900 text-sm">{s.nombre}</h3>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono mt-0.5">
                          <span>{s.codigo}</span>
                          <span>·</span>
                          <span>{s.sector_nombre}</span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                          s.estado === 'CRITICO'
                            ? 'bg-red-100 text-red-800'
                            : s.estado === 'ALERTA'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {s.estado}
                      </span>
                    </div>

                    {/* Grilla con los 5 parámetros exigidos */}
                    <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                      <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                          Salinidad
                        </span>
                        <div className="font-bold text-slate-900 text-sm">
                          {s.salinidad_ppt}{' '}
                          <span className="text-[10px] font-normal text-slate-500">ppt</span>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                          Temp. Agua
                        </span>
                        <div className="font-bold text-slate-900 text-sm">
                          {s.temperatura_agua_c}{' '}
                          <span className="text-[10px] font-normal text-slate-500">°C</span>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                          pH
                        </span>
                        <div className="font-bold text-slate-900 text-sm">{s.ph}</div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                          Conductividad
                        </span>
                        <div className="font-bold text-slate-900 text-sm">
                          {s.conductividad_ms_cm}{' '}
                          <span className="text-[10px] font-normal text-slate-500">mS/cm</span>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-2 rounded-xl border border-slate-100 col-span-2">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                          Oxígeno Disuelto (OD)
                        </span>
                        <div className="font-bold text-slate-900 text-sm">
                          {s.oxigeno_disuelto_mg_l}{' '}
                          <span className="text-[10px] font-normal text-slate-500">mg/L</span>
                        </div>
                      </div>
                    </div>

                    {/* Sólidos Totales Disueltos (TDS) */}
                    <div className="bg-cyan-50/60 border border-cyan-100 p-2.5 rounded-xl text-xs text-cyan-950 flex items-center justify-between mb-3">
                      <span className="font-medium text-cyan-900">Sólidos Disueltos (TDS):</span>
                      <strong className="font-bold text-cyan-950">
                        {s.solidos_totales_disueltos_ppm.toLocaleString('es-CO')} ppm
                      </strong>
                    </div>
                  </div>

                  {/* Footer de tarjeta */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Profundidad: {s.profundidad_m}m</span>
                    <span>Batería: {s.bateria_porcentaje}%</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* VISTA 4: PANEL DE CONTROL C.R.A. (HISTORIAL Y EXPEDIENTES) */}
        {tab === 'cra' && (
          <section className="space-y-4">
            <div className="border-l-4 border-[var(--acento)] pl-3 sm:pl-4">
              <h2 className="titulo-1 text-[var(--tinta)] text-xl sm:text-2xl">
                Panel de Control Institucional C.R.A.
              </h2>
              <p className="cuerpo-chico text-[var(--tinta-suave)] text-xs sm:text-sm">
                Seguimiento de alertas comunitarias, priorización satelital y descarga de expedientes técnicos.
              </p>
            </div>
            <TableroCRA
              reportes={reportes}
              reglasCra={reglasIniciales}
              sectores={sectoresIniciales}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              prioridadesGeo={prioridadesGeo}
              secoGeo={secoGeo}
              cambiosGeo={cambiosGeo}
              sectorActivo={sectorActivo}
              onSelectSector={setSectorActivo}
              onRefresh={refrescarReportes}
              onNotify={notify}
            />
          </section>
        )}
      </main>

      {/* BARRA DE NAVEGACIÓN INFERIOR FIJA PARA MÓVILES (THUMB-FRIENDLY PWA) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--mangle-negro)]/95 backdrop-blur-lg border-t border-white/15 px-2 py-1 flex items-center justify-around shadow-2xl">
        <button
          type="button"
          onClick={() => jumpTo('reportar')}
          className={`flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition ${
            tab === 'reportar'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <Camera className="w-5 h-5" strokeWidth={tab === 'reportar' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">Reportar</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo('mapa')}
          className={`flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition ${
            tab === 'mapa'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <MapIcon className="w-5 h-5" strokeWidth={tab === 'mapa' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">Mapa</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo('sensores')}
          className={`flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition ${
            tab === 'sensores'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <div className="relative">
            <Radio className="w-5 h-5" strokeWidth={tab === 'sensores' ? 2.5 : 2} />
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[var(--cienaga)] animate-pulse" />
          </div>
          <span className="text-[10px] uppercase tracking-wider font-semibold">Sensores</span>
        </button>

        <button
          type="button"
          onClick={() => jumpTo('cra')}
          className={`flex flex-col items-center gap-1 py-1.5 px-3 rounded-xl transition ${
            tab === 'cra'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <ClipboardCheck className="w-5 h-5" strokeWidth={tab === 'cra' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">C.R.A.</span>
        </button>
      </nav>

      {/* Footer Institucional */}
      <footer className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)]/80 border-t-4 border-[var(--cienaga)] mb-14 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between flex-wrap gap-4">
          <img
            src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
            alt="Vigía Manglar"
            className="h-8 sm:h-9 w-auto"
          />
          <span className="cuerpo-chico text-xs">
            Corporación Autónoma Regional del Atlántico (C.R.A.) · ManglarHack 2026
          </span>
        </div>
      </footer>

      {/* Contenedor de Toasts (Notificaciones Flotantes) */}
      <div
        className="fixed bottom-16 md:bottom-5 right-3 md:right-5 flex flex-col gap-2 z-50 max-w-[calc(100vw-24px)]"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] px-4 py-2.5 rounded-[12px] cuerpo-chico font-bold border-l-4 text-xs sm:text-sm shadow-lg ${
              t.variant === 'warn'
                ? 'border-l-[var(--sol-caribe)]'
                : t.variant === 'err'
                ? 'border-l-[var(--mangle-rojo)]'
                : 'border-l-[var(--cienaga)]'
            }`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </>
  );
}
