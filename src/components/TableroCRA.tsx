'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Leaf,
  X,
} from 'lucide-react';
import { formatCodigoExpediente, formatCoordBrand, formatFechaBrand } from '@/lib/geo';
import { actualizarEstadoReporteLocal } from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen } from '@/lib/types';
import ExportadorDatos from './ExportadorDatos';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando mapa del panel...
    </div>
  ),
});

interface TableroCRAProps {
  reportes: ReporteCiudadano[];
  reglasCra: ReglasCRA | null;
  sectores: SectorResumen[];
  manglarGeo: GeoJSON.GeoJsonObject | null;
  riesgoGeo: GeoJSON.GeoJsonObject | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

const ESTADOS_BACKEND: Array<{ value: string; label: string }> = [
  { value: 'recibido', label: 'Pendiente' },
  { value: 'en_inspeccion', label: 'En revisión' },
  { value: 'validado', label: 'Validado' },
  { value: 'atendido', label: 'Atendido' },
  { value: 'descartado', label: 'Descartado' },
];

export default function TableroCRA({
  reportes,
  reglasCra,
  sectores,
  manglarGeo,
  riesgoGeo,
  onRefresh,
  onNotify,
}: TableroCRAProps) {
  const [modalRep, setModalRep] = useState<ReporteCiudadano | null>(null);
  const [filtroSector, setFiltroSector] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');

  const filtrados = reportes.filter((r) => {
    if (filtroSector && r.sector !== filtroSector) return false;
    if (filtroPrioridad && r.prioridad !== filtroPrioridad) return false;
    if (filtroEstado && r.estado_cra !== filtroEstado) return false;
    return true;
  });

  const pendientes = reportes.filter((r) => r.sync_status === 'pendiente').length;
  const prioridadAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const validados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
  ).length;

  const cambiarEstado = async (rep: ReporteCiudadano, nuevoEstado: string) => {
    const targetId = rep.remote_id ?? rep.local_id;
    let syncedRemote = false;

    if (navigator.onLine && rep.remote_id !== undefined) {
      try {
        const res = await fetch(`/hackaton/api/reportes/${encodeURIComponent(String(targetId))}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ estado: nuevoEstado }),
        });
        if (res.ok) syncedRemote = true;
      } catch {
        // Fallback local si no hay red
      }
    }

    await actualizarEstadoReporteLocal(rep.local_id, { estado_cra: nuevoEstado });
    const label = ESTADOS_BACKEND.find((e) => e.value === nuevoEstado)?.label || nuevoEstado;
    onNotify(
      syncedRemote
        ? `Estado actualizado en servidor: ${label}`
        : `Estado actualizado localmente: ${label}`
    );
    await onRefresh();
  };

  const checklists = reglasCra?.listas_chequeo_res_1263_2018 || {};

  return (
    <div className="space-y-6">
      {/* Encabezado institucional claro con vigia-logo-claro.svg */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex flex-wrap items-center justify-between gap-4">
        <img
          src="/hackaton/brand/logos/vigia-logo-claro.svg"
          alt="Vigía Manglar"
          className="h-10 w-auto"
        />
        <ExportadorDatos reportes={filtrados} onNotify={(m) => onNotify(m)} />
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
          <small className="etiqueta block text-[var(--tinta-suave)] uppercase">Total reportes</small>
          <strong className="titulo-1 text-[var(--tinta)]">{reportes.length}</strong>
        </div>
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
          <small className="etiqueta block text-[var(--tinta-suave)] uppercase">Por sincronizar</small>
          <strong className="titulo-1 text-[var(--tinta)]">{pendientes}</strong>
        </div>
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
          <small className="etiqueta block text-[var(--prioridad-alta)] uppercase">Prioridad Alta</small>
          <strong className="titulo-1 text-[var(--prioridad-alta)]">{prioridadAlta}</strong>
        </div>
        <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
          <small className="etiqueta block text-[var(--prioridad-baja)] uppercase">Validados</small>
          <strong className="titulo-1 text-[var(--prioridad-baja)]">{validados}</strong>
        </div>
      </div>

      {/* Mapa a la izquierda, Lista de reportes a la derecha (según Manual de Marca) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
          <h2 className="titulo-2 text-[var(--tinta)] mb-3">Mapa de reportes C.R.A.</h2>
          <MapaManglar
            mode="main"
            manglarGeo={manglarGeo}
            riesgoGeo={riesgoGeo}
            reportes={filtrados}
          />
        </div>

        <div className="lg:col-span-7 bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--borde)]">
            <h2 className="titulo-2 text-[var(--tinta)]">Expedientes ciudadanos</h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={filtroPrioridad}
                onChange={(e) => setFiltroPrioridad(e.target.value)}
                className="min-h-[40px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-2.5 text-xs"
              >
                <option value="">Toda prioridad</option>
                <option value="ALTA">Alta</option>
                <option value="MEDIA">Media</option>
                <option value="REVISION">Baja / Revisión</option>
              </select>
              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className="min-h-[40px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-2.5 text-xs"
              >
                <option value="">Todo estado</option>
                {ESTADOS_BACKEND.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </select>
              <select
                value={filtroSector}
                onChange={(e) => setFiltroSector(e.target.value)}
                className="min-h-[40px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-2.5 text-xs"
              >
                <option value="">Todos los sectores</option>
                {sectores.map((s) => (
                  <option key={s.zona} value={s.sector}>
                    {s.sector}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
            {filtrados.length === 0 ? (
              <p className="cuerpo-chico text-[var(--tinta-suave)] text-center py-8">
                Sin reportes registrados para los filtros seleccionados.
              </p>
            ) : (
              filtrados.map((r) => {
                const codigo = formatCodigoExpediente(r.local_id, r.remote_id);
                return (
                  <div
                    key={r.local_id}
                    className="border border-[var(--borde)] rounded-[12px] p-3.5 bg-[var(--fondo)] flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="codigo font-bold text-[var(--tinta)] bg-[var(--superficie)] px-2 py-0.5 rounded border border-[var(--borde)]">
                        {codigo}
                      </span>
                      <div className="flex items-center gap-2">
                        {r.prioridad === 'ALTA' ? (
                          <span className="etiqueta inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--prioridad-alta-fondo)] text-[var(--prioridad-alta)]">
                            <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
                            Alta
                          </span>
                        ) : r.prioridad === 'MEDIA' ? (
                          <span className="etiqueta inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--prioridad-media-fondo)] text-[var(--prioridad-media)]">
                            <Clock className="w-3.5 h-3.5" strokeWidth={2} />
                            Media
                          </span>
                        ) : (
                          <span className="etiqueta inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--prioridad-baja-fondo)] text-[var(--prioridad-baja)]">
                            <Leaf className="w-3.5 h-3.5" strokeWidth={2} />
                            Baja
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="cuerpo-chico font-bold text-[var(--tinta)]">
                      {r.tipo} · {r.sector}
                    </div>
                    <div className="coordenada text-[var(--tinta-suave)]">
                      {formatCoordBrand(r.lat, r.lon)} · {formatFechaBrand(r.created_at)}
                    </div>
                    <p className="cuerpo-chico text-[var(--tinta-suave)] line-clamp-2">
                      {r.descripcion}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <select
                        value={
                          ESTADOS_BACKEND.some((e) => e.value === r.estado_cra)
                            ? r.estado_cra
                            : 'recibido'
                        }
                        onChange={(e) => cambiarEstado(r, e.target.value)}
                        className="min-h-[40px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-2.5 text-xs font-bold text-[var(--tinta)]"
                      >
                        {ESTADOS_BACKEND.map((est) => (
                          <option key={est.value} value={est.value}>
                            {est.label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => setModalRep(r)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 bg-[var(--superficie)] border border-[var(--borde)] hover:border-[var(--acento)] text-[var(--tinta)] px-3 rounded-[6px] text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
                        Ver expediente
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Checklist Resolución 1263 */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 sm:p-5">
        <h3 className="titulo-2 text-[var(--tinta)] flex items-center gap-2 mb-3">
          <ClipboardCheck className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
          Lista de chequeo normativa (Resolución 1263 de 2018)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {Object.entries(checklists).map(([titulo, items]) => (
            <div
              key={titulo}
              className="bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] p-3.5"
            >
              <h4 className="etiqueta uppercase text-[var(--acento)] mb-2">{titulo}</h4>
              <ul className="list-disc pl-4 space-y-1 cuerpo-chico text-[var(--tinta-suave)]">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Modal detalle */}
      {modalRep && (
        <div
          className="fixed inset-0 bg-[#10293a]/70 grid place-items-center p-4 z-50"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] max-w-lg w-full max-h-[90vh] overflow-y-auto"
            style={{ boxShadow: 'var(--sombra-hoja)' }}
          >
            <div className="flex items-center justify-between p-4 border-b border-[var(--borde)]">
              <div>
                <span className="codigo text-[var(--acento)] font-bold block">
                  {formatCodigoExpediente(modalRep.local_id, modalRep.remote_id)}
                </span>
                <h3 className="titulo-2 text-[var(--tinta)]">
                  {modalRep.tipo} · {modalRep.sector}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalRep(null)}
                className="text-[var(--tinta-suave)] hover:text-[var(--tinta)] cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>
            <div className="p-4 cuerpo-chico space-y-2.5">
              {modalRep.foto_data_url ? (
                <div className="relative">
                  <img
                    src={modalRep.foto_data_url}
                    alt="Evidencia"
                    className="w-full max-h-60 object-cover rounded-[6px]"
                  />
                  <img
                    src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
                    alt=""
                    className="w-7 h-7 absolute top-2.5 right-2.5 opacity-85"
                  />
                </div>
              ) : (
                <p className="text-[var(--tinta-suave)]">Sin fotografía adjunta.</p>
              )}
              <div>
                <strong>Guardián:</strong> {modalRep.perfil}
              </div>
              <div className="coordenada">
                <strong>Fecha:</strong> {formatFechaBrand(modalRep.created_at)}
              </div>
              <div className="coordenada">
                <strong>Ubicación:</strong> {formatCoordBrand(modalRep.lat, modalRep.lon)} (±
                {modalRep.accuracy} m)
              </div>
              <div>
                <strong>Validación IA:</strong> {modalRep.ia_confidence_score}/100 (
                {modalRep.ia_detalle})
              </div>
              <div>
                <strong>Descripción:</strong>
                <p className="mt-1 text-[var(--tinta-suave)]">{modalRep.descripcion}</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-3">
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'validado');
                    setModalRep(null);
                  }}
                  className="min-h-[48px] inline-flex items-center gap-1.5 bg-[var(--acento)] text-[var(--sobre-acento)] font-bold px-4 rounded-[12px] cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" strokeWidth={2} />
                  Validar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'en_inspeccion');
                    setModalRep(null);
                  }}
                  className="min-h-[48px] bg-[var(--prioridad-media-fondo)] text-[var(--prioridad-media)] font-bold px-4 rounded-[12px] cursor-pointer"
                >
                  En revisión
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'descartado');
                    setModalRep(null);
                  }}
                  className="min-h-[48px] border border-[var(--borde)] text-[var(--tinta)] font-bold px-4 rounded-[12px] cursor-pointer"
                >
                  Descartar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
