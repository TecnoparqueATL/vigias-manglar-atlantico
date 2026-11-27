'use client';

import dynamic from 'next/dynamic';
import { Layers, Map as MapIcon, ShieldCheck } from 'lucide-react';
import DatosAbiertosPublicos from '@/components/DatosAbiertosPublicos';
import TelemetriaCards from '@/components/TelemetriaCards';
import { useApp } from '@/lib/AppContext';
import type { SectorResumen } from '@/lib/types';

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

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="border-l-4 border-[var(--acento)] pl-4">
        <div className="flex items-center gap-2">
          <MapIcon className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
          <h2 className="titulo-1 text-[var(--tinta)]">Visor satelital de manglar</h2>
        </div>
        <p className="cuerpo-chico text-[var(--tinta-suave)]">
          Capas oficiales C.R.A. · Registros ciudadanos en tiempo real
        </p>
      </div>

      {/* Selector de sector */}
      {sectores.length > 0 && (
        <div className="flex gap-2 flex-wrap">
          {sectores.map((s) => (
            <button
              key={s.sector}
              type="button"
              onClick={() => setSectorActivo(sectorActivo?.sector === s.sector ? null : s)}
              className={`px-3 py-1.5 rounded-full text-sm font-semibold border min-h-[36px] transition-colors ${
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

      {/* Layer toggles */}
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
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border min-h-[32px] transition-colors ${
              visibleLayers[key]
                ? 'bg-[var(--acento)] text-[var(--sobre-acento)] border-[var(--acento)]'
                : 'border-[var(--borde)] text-[var(--tinta-suave)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Leyenda Prioridades C.R.A. */}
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

      {/* Mapa */}
      <div className="relative z-0 isolate rounded-[12px] overflow-hidden border border-[var(--borde)]">
        <MapaManglar
          mode="main"
          reportes={reportes}
          manglarGeo={manglarGeo}
          riesgoGeo={riesgoGeo}
          secoGeo={secoGeo}
          cambiosGeo={cambiosGeo}
          prioridadesGeo={prioridadesGeo}
          sectorActivo={sectorActivo}
          visibleLayers={visibleLayers}
        />
      </div>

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
