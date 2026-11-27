'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import useSWR from 'swr';
import { Activity, AlertTriangle, Flame, Radio } from 'lucide-react';
import { useApp } from '@/lib/AppContext';
import { getSensoresSimulados } from '@/lib/sensores';
import type { SensorIoT } from '@/lib/types';
import { IconCE, IconO2, IconPh, IconSal, IconTDS, IconTemp } from './SensorIcons';

const MapaCalorLanding = dynamic(() => import('./MapaCalorLanding'), {
  ssr: false,
  loading: () => (
    <div className="h-[400px] w-full rounded-[14px] border border-[var(--borde)] bg-slate-100 grid place-items-center text-sm text-slate-600">
      Cargando mapa de calor territorial...
    </div>
  ),
});

export default function LandingMetricasYMapa() {
  const { reportes } = useApp();
  const [selectedSensorId, setSelectedSensorId] = useState<string | null>(null);

  const { data: sensores = getSensoresSimulados() } = useSWR<SensorIoT[]>(
    '/hackaton/api/sensores',
    async (url: string) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return getSensoresSimulados();
        const json = (await res.json()) as { sensores?: SensorIoT[] };
        return Array.isArray(json.sensores) && json.sensores.length > 0
          ? json.sensores
          : getSensoresSimulados();
      } catch {
        return getSensoresSimulados();
      }
    },
    { refreshInterval: 15000, keepPreviousData: true }
  );

  const sensorActivo = sensores.find((s) => s.id === selectedSensorId) || null;

  const totalReportes = reportes.length;
  const reportesAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const reportesValidados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
  ).length;

  const sensoresAlerta = sensores.filter((s) => s.estado !== 'OPTIMO').length;
  const n = sensores.length || 1;

  const valTemp = sensorActivo
    ? sensorActivo.temperatura_agua_c.toFixed(1)
    : (sensores.reduce((acc, s) => acc + (s.temperatura_agua_c ?? 0), 0) / n).toFixed(1);
  const valOxigeno = sensorActivo
    ? sensorActivo.oxigeno_disuelto_mg_l.toFixed(2)
    : (sensores.reduce((acc, s) => acc + (s.oxigeno_disuelto_mg_l ?? 0), 0) / n).toFixed(2);
  const valPh = sensorActivo
    ? sensorActivo.ph.toFixed(2)
    : (sensores.reduce((acc, s) => acc + (s.ph ?? 0), 0) / n).toFixed(2);
  const valCe = sensorActivo
    ? sensorActivo.conductividad_ms_cm.toFixed(1)
    : (sensores.reduce((acc, s) => acc + (s.conductividad_ms_cm ?? 0), 0) / n).toFixed(1);
  const valSalinidad = sensorActivo
    ? sensorActivo.salinidad_ppt.toFixed(1)
    : (sensores.reduce((acc, s) => acc + (s.salinidad_ppt ?? 0), 0) / n).toFixed(1);
  const valTds = sensorActivo
    ? Math.round(sensorActivo.solidos_totales_disueltos_ppm ?? 0)
    : Math.round(sensores.reduce((acc, s) => acc + (s.solidos_totales_disueltos_ppm ?? 0), 0) / n);

  return (
    <section className="space-y-4">
      <div className="border-l-4 border-[var(--acento)] pl-4 flex items-center justify-between flex-wrap gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            <h2 className="titulo-1 text-[var(--tinta)]">
              Monitoreo en vivo: reportes, sensores IoT y mapa de calor
            </h2>
          </div>
          <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
            Haz clic en cualquier estación IoT abajo o en el mapa para ver sus 6 variables en tiempo real.
          </p>
        </div>
      </div>

      {/* Resumen reportes + estaciones */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase text-[var(--tinta-suave)]">
              Reportes ciudadanos
            </span>
            <div className="titulo-2 text-[var(--tinta)] font-mono mt-0.5">{totalReportes}</div>
            <div className="text-xs text-[var(--tinta-suave)]">{reportesValidados} en gestión C.R.A.</div>
          </div>
          <Activity className="w-8 h-8 text-[var(--acento)] opacity-80" />
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase text-red-700">Prioridad Alta</span>
            <div className="titulo-2 text-red-700 font-mono mt-0.5">{reportesAlta}</div>
            <div className="text-xs text-[var(--tinta-suave)]">Alertas en zona crítica</div>
          </div>
          <AlertTriangle className="w-8 h-8 text-red-600 opacity-80" />
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase text-[var(--cienaga)]">
              Estaciones IoT activas
            </span>
            <div className="titulo-2 text-[var(--tinta)] font-mono mt-0.5">{sensores.length}</div>
            <div className="text-xs text-[var(--tinta-suave)]">{sensoresAlerta} en alerta</div>
          </div>
          <Radio className="w-8 h-8 text-[var(--cienaga)] opacity-80" />
        </div>
      </div>

      {/* Selector interactivo de estación IoT */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3 space-y-2.5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--tinta-suave)]">
            {sensorActivo ? (
              <>
                Estación seleccionada:{' '}
                <b className="text-[var(--tinta)]">
                  {sensorActivo.codigo} · {sensorActivo.nombre}
                </b>{' '}
                ({sensorActivo.sector_nombre})
              </>
            ) : (
              `Promedio general de las ${sensores.length} estaciones IoT`
            )}
          </span>
          {sensorActivo && (
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                sensorActivo.estado === 'CRITICO'
                  ? 'bg-red-100 text-red-800'
                  : sensorActivo.estado === 'ALERTA'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {sensorActivo.estado} · {sensorActivo.estado_label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedSensorId(null)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer shrink-0 ${
              !sensorActivo
                ? 'bg-[var(--acento)] text-white border-[var(--acento)]'
                : 'bg-[var(--fondo)] text-[var(--tinta-suave)] border-[var(--borde)] hover:border-[var(--acento)]'
            }`}
          >
            Todas (Promedio)
          </button>
          {sensores.map((s) => {
            const active = selectedSensorId === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedSensorId(active ? null : s.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--mangle-negro)] text-white border-[var(--mangle-negro)]'
                    : 'bg-[var(--fondo)] text-[var(--tinta)] border-[var(--borde)] hover:border-[var(--cienaga)]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    s.estado === 'CRITICO'
                      ? 'bg-red-500'
                      : s.estado === 'ALERTA'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
                  }`}
                />
                <span className="font-mono">{s.codigo}</span>
                <span className="hidden sm:inline truncate max-w-[140px]">{s.nombre}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 variables IoT con sus nuevos iconos (cambian según estación seleccionada) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconTemp className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Temp. Agua</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{valTemp} °C</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconO2 className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Oxígeno O₂</div>
            <div className="text-lg font-black font-mono text-teal-800">{valOxigeno} mg/L</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconPh className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Potencial pH</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{valPh}</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconCE className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Conduct. CE</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{valCe} mS/cm</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconSal className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Salinidad</div>
            <div className="text-lg font-black font-mono text-cyan-800">{valSalinidad} ppt</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconTDS className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Sólidos TDS</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">
              {valTds.toLocaleString('es-CO')} ppm
            </div>
          </div>
        </div>
      </div>

      {/* Mapa de calor */}
      <MapaCalorLanding
        reportes={reportes}
        sensores={sensores}
        selectedSensorId={selectedSensorId}
        onSelectSensor={setSelectedSensorId}
      />

      {/* Leyenda del mapa de calor */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--tinta-suave)] bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block" />
          Alta densidad / Prioridad alta
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
          Densidad media
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" />
          Hallazgo / Revisión
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-teal-500 border border-slate-800 inline-block" />
          Estación IoT en vivo (clic para inspeccionar)
        </span>
      </div>
    </section>
  );
}
