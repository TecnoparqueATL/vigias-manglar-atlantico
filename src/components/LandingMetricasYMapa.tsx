'use client';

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

  const totalReportes = reportes.length;
  const reportesAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const reportesValidados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
  ).length;

  const sensoresAlerta = sensores.filter((s) => s.estado !== 'OPTIMO').length;
  const n = sensores.length || 1;
  const avgTemp = (sensores.reduce((acc, s) => acc + (s.temperatura_agua_c ?? 0), 0) / n).toFixed(1);
  const avgOxigeno = (sensores.reduce((acc, s) => acc + (s.oxigeno_disuelto_mg_l ?? 0), 0) / n).toFixed(2);
  const avgPh = (sensores.reduce((acc, s) => acc + (s.ph ?? 0), 0) / n).toFixed(2);
  const avgCe = (sensores.reduce((acc, s) => acc + (s.conductividad_ms_cm ?? 0), 0) / n).toFixed(1);
  const avgSalinidad = (sensores.reduce((acc, s) => acc + (s.salinidad_ppt ?? 0), 0) / n).toFixed(1);
  const avgTds = Math.round(
    sensores.reduce((acc, s) => acc + (s.solidos_totales_disueltos_ppm ?? 0), 0) / n
  );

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
            Indicadores de reportes comunitarios y las 6 variables fisicoquímicas medidas por las{' '}
            <b>{sensores.length} estaciones IoT</b> en tiempo real.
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

      {/* 6 variables IoT con sus nuevos iconos */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconTemp className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Temp. Agua</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{avgTemp} °C</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconO2 className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Oxígeno O₂</div>
            <div className="text-lg font-black font-mono text-teal-800">{avgOxigeno} mg/L</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconPh className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Potencial pH</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{avgPh}</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconCE className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Conduct. CE</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">{avgCe} mS/cm</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconSal className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Salinidad</div>
            <div className="text-lg font-black font-mono text-cyan-800">{avgSalinidad} ppt</div>
          </div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5 flex items-center gap-3">
          <IconTDS className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase text-[var(--tinta-suave)] truncate">Sólidos TDS</div>
            <div className="text-lg font-black font-mono text-[var(--tinta)]">
              {avgTds.toLocaleString('es-CO')} ppm
            </div>
          </div>
        </div>
      </div>

      {/* Mapa de calor */}
      <MapaCalorLanding reportes={reportes} sensores={sensores} />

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
          Estación IoT en vivo
        </span>
      </div>
    </section>
  );
}
