'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  Droplets,
  Layers,
  Map as MapIcon,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Thermometer,
  Wind,
} from 'lucide-react';
import DatosAbiertosPublicos from '@/components/DatosAbiertosPublicos';
import TelemetriaCards from '@/components/TelemetriaCards';
import { useApp } from '@/lib/AppContext';
import { getSensoresSimulados } from '@/lib/sensores';
import type { SectorResumen, SensorIoT } from '@/lib/types';

const MapaManglar = dynamic(() => import('@/components/MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[500px] w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando visor satelital...
    </div>
  ),
});

interface Props {
  sectores: SectorResumen[];
  carbonoTotal: number;
}

export default function MapaView({ sectores, carbonoTotal }: Props) {
  const {
    reportes,
    manglarGeo,
    riesgoGeo,
    secoGeo,
    cambiosGeo,
    prioridadesGeo,
    sectorActivo,
    setSectorActivo,
    visibleLayers,
    setVisibleLayers,
  } = useApp();

  const [tabMapa, setTabMapa] = useState<'reportes' | 'iot'>('reportes');
  const [sensores, setSensores] = useState<SensorIoT[]>(() => getSensoresSimulados());
  const [cargandoSensores, setCargandoSensores] = useState(false);
  const [sensorFoco, setSensorFoco] = useState<[number, number] | null>(null);

  const cargarSensores = async (manual = false) => {
    if (manual) setCargandoSensores(true);
    try {
      const res = await fetch('/hackaton/api/sensores', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; sensores?: SensorIoT[] };
        if (data.ok && Array.isArray(data.sensores) && data.sensores.length > 0) {
          setSensores(data.sensores);
          return;
        }
      }
    } catch {
      // Fallback local
    } finally {
      if (manual) setCargandoSensores(false);
    }
    setSensores(getSensoresSimulados());
  };

  // Auto-refresco en vivo cada 10 segundos para el mapa IoT
  useEffect(() => {
    cargarSensores(false);
    const timer = setInterval(() => {
      cargarSensores(false);
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const optimos = sensores.filter((s) => s.estado === 'OPTIMO').length;
  const alertas = sensores.filter((s) => s.estado === 'ALERTA').length;
  const criticos = sensores.filter((s) => s.estado === 'CRITICO').length;
  const avgSal = (
    sensores.reduce((acc, s) => acc + s.salinidad_ppt, 0) / (sensores.length || 1)
  ).toFixed(1);
  const avgOd = (
    sensores.reduce((acc, s) => acc + (s.oxigeno_disuelto_mg_l ?? 0), 0) / (sensores.length || 1)
  ).toFixed(2);
  const avgTemp = (
    sensores.reduce((acc, s) => acc + s.temperatura_agua_c, 0) / (sensores.length || 1)
  ).toFixed(1);

  return (
    <section className="space-y-6">
      {/* Header + Tabs de mapas */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="border-l-4 border-[var(--acento)] pl-4">
          <div className="flex items-center gap-2">
            <MapIcon className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            <h2 className="titulo-1 text-[var(--tinta)]">Visor cartográfico del manglar</h2>
          </div>
          <p className="cuerpo-chico text-[var(--tinta-suave)]">
            Capas oficiales C.R.A. · Reportes ciudadanos y red de sensores IoT en tiempo real
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Tipo de mapa"
          className="inline-flex bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-1 gap-1 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tabMapa === 'reportes'}
            onClick={() => setTabMapa('reportes')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-sm font-bold min-h-[40px] transition-colors cursor-pointer ${
              tabMapa === 'reportes'
                ? 'bg-[var(--acento)] text-[var(--sobre-acento)]'
                : 'text-[var(--tinta-suave)] hover:text-[var(--tinta)]'
            }`}
          >
            <MapPin className="w-4 h-4" strokeWidth={2} />
            <span>Mapa de Reportes</span>
            <span
              className={`text-xs px-1.5 py-0.5 rounded-full font-mono ${
                tabMapa === 'reportes'
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--fondo)] text-[var(--tinta)]'
              }`}
            >
              {reportes.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tabMapa === 'iot'}
            onClick={() => setTabMapa('iot')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-sm font-bold min-h-[40px] transition-colors cursor-pointer ${
              tabMapa === 'iot'
                ? 'bg-[var(--acento)] text-[var(--sobre-acento)]'
                : 'text-[var(--tinta-suave)] hover:text-[var(--tinta)]'
            }`}
          >
            <Radio className="w-4 h-4" strokeWidth={2} />
            <span>Mapa de IoT</span>
            <span
              className={`text-xs px-1.5 py-0.5 rounded-full font-mono ${
                tabMapa === 'iot'
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--fondo)] text-[var(--tinta)]'
              }`}
            >
              {sensores.length}
            </span>
          </button>
        </div>
      </div>

      {/* Selector de sector */}
      {sectores.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {sectores.map((s) => (
            <button
              key={s.sector}
              type="button"
              onClick={() => {
                setSensorFoco(null);
                setSectorActivo(sectorActivo?.sector === s.sector ? null : s);
              }}
              className={`px-3 py-1.5 rounded-full text-sm font-semibold border min-h-[36px] transition-colors cursor-pointer ${
                sectorActivo?.sector === s.sector
                  ? 'bg-[var(--cienaga)] text-[var(--mangle-blanco)] border-[var(--cienaga)]'
                  : 'border-[var(--borde)] text-[var(--tinta-suave)] hover:border-[var(--cienaga)]'
              }`}
            >
              {s.sector}
            </button>
          ))}
        </div>
      )}

      {/* ==================== TAB 1: MAPA DE REPORTES ==================== */}
      {tabMapa === 'reportes' && (
        <div className="space-y-4">
          <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3 flex gap-2 flex-wrap items-center">
            <Layers className="w-4 h-4 text-[var(--tinta-suave)] shrink-0" strokeWidth={2} />
            {(
              [
                { key: 'manglar', label: 'Manglar 2025' },
                { key: 'riesgo', label: 'Riesgo' },
                { key: 'seco', label: 'Seco 2026' },
                { key: 'cambios', label: 'Cambios' },
                { key: 'prioridades', label: 'Prioridades C.R.A.' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setVisibleLayers((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border min-h-[32px] transition-colors cursor-pointer ${
                  visibleLayers[key]
                    ? 'bg-[var(--acento)] text-[var(--sobre-acento)] border-[var(--acento)]'
                    : 'border-[var(--borde)] text-[var(--tinta-suave)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {visibleLayers.prioridades && (
            <div className="flex flex-wrap items-center gap-4 px-1 cuerpo-chico text-[var(--tinta-suave)]">
              <span className="font-bold text-[var(--tinta)]">Prioridades C.R.A.:</span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ background: '#dc2626' }} />
                Alta
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ background: '#ea580c' }} />
                Media
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm inline-block" style={{ background: '#16a34a' }} />
                Baja
              </span>
            </div>
          )}

          <div className="relative z-0 isolate rounded-[12px] overflow-hidden border border-[var(--borde)]">
            <MapaManglar
              key="mapa-reportes"
              mode="main"
              reportes={reportes}
              sensores={[]}
              manglarGeo={manglarGeo}
              riesgoGeo={riesgoGeo}
              secoGeo={secoGeo}
              cambiosGeo={cambiosGeo}
              prioridadesGeo={prioridadesGeo}
              sectorActivo={sectorActivo}
              visibleLayers={{ ...visibleLayers, sensores: false }}
            />
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MAPA DE SENSORES IOT ==================== */}
      {tabMapa === 'iot' && (
        <div className="space-y-4">
          {/* Barra superior de estado IoT + leyenda + botón refrescar */}
          <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 cuerpo-chico text-[var(--tinta-suave)]">
              <span className="font-bold text-[var(--tinta)] inline-flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
                Estado de sensores (actualiza cada 10 s):
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full inline-block" style={{ background: '#3ccbbe' }} />
                Óptimo ({optimos})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full inline-block" style={{ background: '#f2b84b' }} />
                Alerta ({alertas})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full inline-block" style={{ background: '#d9534a' }} />
                Crítico ({criticos})
              </span>
            </div>

            <button
              type="button"
              onClick={() => cargarSensores(true)}
              disabled={cargandoSensores}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[var(--borde)] text-xs font-bold text-[var(--tinta)] hover:border-[var(--acento)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargandoSensores ? 'animate-spin' : ''}`} />
              Actualizar ahora
            </button>
          </div>

          {/* KPIs rápidos IoT */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[var(--tinta-suave)] font-bold">
                <Droplets className="w-4 h-4 text-[var(--acento)]" />
                Salinidad media
              </div>
              <div className="titulo-2 font-mono text-[var(--tinta)] mt-1">{avgSal} ppt</div>
            </div>
            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[var(--tinta-suave)] font-bold">
                <Wind className="w-4 h-4 text-[var(--acento)]" />
                Oxígeno disuelto
              </div>
              <div className="titulo-2 font-mono text-[var(--tinta)] mt-1">{avgOd} mg/L</div>
            </div>
            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[var(--tinta-suave)] font-bold">
                <Thermometer className="w-4 h-4 text-[var(--acento)]" />
                Temp. agua media
              </div>
              <div className="titulo-2 font-mono text-[var(--tinta)] mt-1">{avgTemp} °C</div>
            </div>
            <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3">
              <div className="flex items-center gap-1.5 text-xs text-[var(--tinta-suave)] font-bold">
                <Activity className="w-4 h-4 text-[var(--acento)]" />
                Estaciones activas
              </div>
              <div className="titulo-2 font-mono text-[var(--tinta)] mt-1">
                {sensores.length} nodos
              </div>
            </div>
          </div>

          {/* Mapa dedicado de Sensores IoT */}
          <div className="relative z-0 isolate rounded-[12px] overflow-hidden border border-[var(--borde)]">
            <MapaManglar
              key="mapa-iot"
              mode="main"
              center={sensorFoco || undefined}
              reportes={[]}
              sensores={sensores}
              manglarGeo={manglarGeo}
              riesgoGeo={null}
              secoGeo={null}
              cambiosGeo={null}
              prioridadesGeo={null}
              sectorActivo={sensorFoco ? null : sectorActivo}
              visibleLayers={{
                manglar: true,
                riesgo: false,
                seco: false,
                cambios: false,
                prioridades: false,
                sensores: true,
              }}
            />
          </div>

          {/* Lista compacta de estaciones IoT (clic para enfocar en el mapa) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {sensores.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSensorFoco([s.lat, s.lon])}
                className="text-left bg-[var(--superficie)] border border-[var(--borde)] hover:border-[var(--acento)] rounded-[12px] p-3.5 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-[var(--tinta-suave)]">{s.codigo}</div>
                    <div className="font-bold text-sm text-[var(--tinta)] truncate">{s.nombre}</div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      s.estado === 'CRITICO'
                        ? 'bg-[var(--prioridad-alta-fondo)] text-[var(--prioridad-alta)]'
                        : s.estado === 'ALERTA'
                          ? 'bg-[var(--prioridad-media-fondo)] text-[var(--prioridad-media)]'
                          : 'bg-[var(--prioridad-baja-fondo)] text-[var(--prioridad-baja)]'
                    }`}
                  >
                    {s.estado}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono text-xs pt-2 border-t border-[var(--borde)]">
                  <div>
                    <span className="block text-[10px] text-[var(--tinta-suave)]">Sal.</span>
                    <b>{s.salinidad_ppt} ppt</b>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[var(--tinta-suave)]">OD</span>
                    <b>{s.oxigeno_disuelto_mg_l} mg/L</b>
                  </div>
                  <div>
                    <span className="block text-[10px] text-[var(--tinta-suave)]">pH</span>
                    <b>{s.ph}</b>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Telemetría + métricas */}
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
                <b className="text-[var(--prioridad-alta)]">{sectorActivo.perdida_ha} ha</b>
                {' '}· Ganancia:{' '}
                <b className="text-[var(--prioridad-baja)]">{sectorActivo.ganancia_ha} ha</b>
              </div>
              <div>
                Altura dosel mediana: <b>{sectorActivo.altura_mediana_m} m</b> (p90:{' '}
                {sectorActivo.altura_p90_m} m)
              </div>
            </div>
          ) : (
            <p className="cuerpo-chico text-[var(--tinta-suave)]">Selecciona un sector arriba.</p>
          )}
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
              Plan de Manejo C.R.A.: <b>19 834 ha</b> (5 199 polígonos)
            </div>
            <div>
              Validación campo: <b>325 puntos</b>
            </div>
          </div>
        </div>
      </div>

      <DatosAbiertosPublicos />
    </section>
  );
}
