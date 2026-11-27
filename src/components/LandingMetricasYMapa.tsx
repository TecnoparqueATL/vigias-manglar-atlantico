'use client';

import dynamic from 'next/dynamic';
import useSWR from 'swr';
import {
  Activity,
  AlertTriangle,
  Droplets,
  Flame,
  Radio,
  Thermometer,
} from 'lucide-react';
import { useApp } from '@/lib/AppContext';
import { getSensoresSimulados } from '@/lib/sensores';
import type { SensorIoT } from '@/lib/types';

const MapaCalorLanding = dynamic(() => import('./MapaCalorLanding'), {
  ssr: false,
  loading: () => (
    <div className="h-[360px] sm:h-[420px] w-full rounded-[14px] border border-[var(--borde)] bg-slate-900 grid place-items-center text-sm text-slate-300">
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
  const avgSalinidad = (
    sensores.reduce((acc, s) => acc + s.salinidad_ppt, 0) / (sensores.length || 1)
  ).toFixed(1);
  const avgOxigeno = (
    sensores.reduce((acc, s) => acc + (s.oxigeno_disuelto_mg_l ?? 0), 0) / (sensores.length || 1)
  ).toFixed(2);
  const avgTemp = (
    sensores.reduce((acc, s) => acc + s.temperatura_agua_c, 0) / (sensores.length || 1)
  ).toFixed(1);

  return (
    <section className="space-y-4">
      <div className="border-l-4 border-[var(--acento)] pl-4 flex items-center justify-between flex-wrap gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            <h2 className="titulo-1 text-[var(--tinta)]">
              Monitoreo en vivo: reportes, sensores y mapa de calor
            </h2>
          </div>
          <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
            Densidad de incidentes reportados por la comunidad y estado hidrológico de la red IoT en el Atlántico.
          </p>
        </div>
      </div>

      {/* Tarjetas métricas en vivo */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--tinta-suave)]">
            <Activity className="w-3.5 h-3.5 text-[var(--acento)]" />
            <span>Reportes</span>
          </div>
          <div className="titulo-2 text-[var(--tinta)] font-mono mt-1">{totalReportes}</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">{reportesValidados} en gestión</div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-red-700">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Prioridad Alta</span>
          </div>
          <div className="titulo-2 text-red-700 font-mono mt-1">{reportesAlta}</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">Alertas críticas</div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--cienaga)]">
            <Radio className="w-3.5 h-3.5" />
            <span>Sensores IoT</span>
          </div>
          <div className="titulo-2 text-[var(--tinta)] font-mono mt-1">{sensores.length}</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">{sensoresAlerta} en alerta</div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-cyan-700">
            <Droplets className="w-3.5 h-3.5" />
            <span>Salinidad Media</span>
          </div>
          <div className="titulo-2 text-cyan-800 font-mono mt-1">{avgSalinidad} ppt</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">Red costera</div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-teal-700">
            <Droplets className="w-3.5 h-3.5" />
            <span>Oxígeno (O₂)</span>
          </div>
          <div className="titulo-2 text-teal-800 font-mono mt-1">{avgOxigeno} mg/L</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">Promedio disuelto</div>
        </div>

        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-3.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-amber-700">
            <Thermometer className="w-3.5 h-3.5" />
            <span>Temp. Agua</span>
          </div>
          <div className="titulo-2 text-amber-800 font-mono mt-1">{avgTemp} °C</div>
          <div className="text-[11px] text-[var(--tinta-suave)]">Estaciones activas</div>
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
          <span className="w-3 h-3 rounded-full bg-teal-400 border border-slate-800 inline-block" />
          Estación IoT en vivo
        </span>
      </div>
    </section>
  );
}
