'use client';

import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Eye, X } from 'lucide-react';
import { actualizarEstadoReporteLocal } from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano } from '@/lib/types';
import ExportadorDatos from './ExportadorDatos';

interface TableroCRAProps {
  reportes: ReporteCiudadano[];
  reglasCra: ReglasCRA | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

const ESTADOS_BACKEND: Array<{ value: string; label: string }> = [
  { value: 'recibido', label: 'Recibido' },
  { value: 'validado', label: 'Validado' },
  { value: 'en_inspeccion', label: 'En inspección' },
  { value: 'atendido', label: 'Atendido' },
  { value: 'descartado', label: 'Descartado' },
];

export default function TableroCRA({
  reportes,
  reglasCra,
  onRefresh,
  onNotify,
}: TableroCRAProps) {
  const [modalRep, setModalRep] = useState<ReporteCiudadano | null>(null);
  const [filtroSector, setFiltroSector] = useState('');

  const filtrados = filtroSector
    ? reportes.filter((r) => r.sector === filtroSector)
    : reportes;

  const pendientes = reportes.filter((r) => r.sync_status === 'pendiente').length;
  const prioridadAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const validados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido', 'En revisión', 'Aprobada', 'En ejecución'].includes(
      r.estado_cra
    )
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
        // Fallback local si hay error de red
      }
    }

    await actualizarEstadoReporteLocal(rep.local_id, { estado_cra: nuevoEstado });
    onNotify(
      syncedRemote
        ? `Estado sincronizado con C.R.A.: ${nuevoEstado}`
        : `Estado actualizado localmente: ${nuevoEstado}`
    );
    await onRefresh();
  };

  const sectoresUnicos = Array.from(new Set(reportes.map((r) => r.sector)));
  const checklists = reglasCra?.listas_chequeo_res_1263_2018 || {};

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#e2e8e2] border-t-4 border-t-[#4b9e55] rounded-xl p-4 shadow-sm">
          <small className="block text-xs font-bold uppercase text-[#6b786e]">Total Reportes</small>
          <strong className="text-2xl font-black text-[#253526]">{reportes.length}</strong>
        </div>
        <div className="bg-white border border-[#e2e8e2] border-t-4 border-t-[#ecb338] rounded-xl p-4 shadow-sm">
          <small className="block text-xs font-bold uppercase text-[#6b786e]">Pendientes Sync</small>
          <strong className="text-2xl font-black text-[#253526]">{pendientes}</strong>
        </div>
        <div className="bg-white border border-[#e2e8e2] border-t-4 border-t-[#d15e5e] rounded-xl p-4 shadow-sm">
          <small className="block text-xs font-bold uppercase text-[#6b786e]">Prioridad ALTA</small>
          <strong className="text-2xl font-black text-[#253526]">{prioridadAlta}</strong>
        </div>
        <div className="bg-white border border-[#e2e8e2] border-t-4 border-t-[#4b9e55] rounded-xl p-4 shadow-sm">
          <small className="block text-xs font-bold uppercase text-[#6b786e]">En Gestión C.R.A.</small>
          <strong className="text-2xl font-black text-[#253526]">{validados}</strong>
        </div>
      </div>

      {/* Tabla de Expedientes */}
      <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[#e2e8e2]">
          <div>
            <h2 className="text-base font-black text-[#253526]">
              Expedientes Ciudadanos y Flujo C.R.A.
            </h2>
            <p className="text-xs text-[#6b786e]">
              Gestión de estados oficiales y exportación inmediata en formatos abiertos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filtroSector}
              onChange={(e) => setFiltroSector(e.target.value)}
              className="bg-white border border-[#cfd8d0] rounded-md px-2.5 py-1.5 text-xs"
            >
              <option value="">Todos los sectores</option>
              {sectoresUnicos.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <ExportadorDatos reportes={filtrados} onNotify={(m) => onNotify(m)} />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f8faf8] text-[#253526] font-black border-b border-[#e2e8e2]">
                <th className="p-2.5">Fecha</th>
                <th className="p-2.5">Sector / Prioridad</th>
                <th className="p-2.5">Novedad y Vigía</th>
                <th className="p-2.5">GPS / Precisión</th>
                <th className="p-2.5">Filtro IA</th>
                <th className="p-2.5">Estado C.R.A.</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[#6b786e]">
                    Sin reportes registrados aún.
                  </td>
                </tr>
              ) : (
                filtrados.map((r) => (
                  <tr key={r.local_id} className="border-b border-[#e2e8e2] align-top">
                    <td className="p-2.5">
                      <div>{new Date(r.created_at).toLocaleString('es-CO')}</div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.sync_status === 'sincronizado'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {r.sync_status}
                      </span>
                    </td>
                    <td className="p-2.5">
                      <div className="font-bold text-[#253526]">{r.sector}</div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          r.prioridad === 'ALTA'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.prioridad}
                      </span>
                    </td>
                    <td className="p-2.5">
                      <div className="font-bold">{r.tipo}</div>
                      <div className="text-[#4a554c]">{r.perfil}</div>
                      <div className="text-[#6b786e] line-clamp-2">{r.descripcion}</div>
                    </td>
                    <td className="p-2.5 tabular-nums">
                      <div>
                        {r.lat}, {r.lon}
                      </div>
                      <div className="text-[#6b786e]">
                        ±{r.accuracy} m ({r.confiabilidad_gps})
                      </div>
                    </td>
                    <td className="p-2.5 font-bold">{r.ia_confidence_score}/100</td>
                    <td className="p-2.5">
                      <select
                        value={
                          ESTADOS_BACKEND.some((e) => e.value === r.estado_cra)
                            ? r.estado_cra
                            : 'recibido'
                        }
                        onChange={(e) => cambiarEstado(r, e.target.value)}
                        className="bg-white border border-[#cfd8d0] rounded px-2 py-1 text-xs block mb-1.5"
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
                        className="inline-flex items-center gap-1 border border-[#e2e8e2] hover:border-[#4b9e55] text-[#253526] px-2 py-1 rounded text-[11px] font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#4b9e55]" />
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Checklist Resolución 1263 */}
      <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
        <h3 className="text-base font-black text-[#253526] flex items-center gap-2 mb-3">
          <ClipboardCheck className="w-4 h-4 text-[#4b9e55]" />
          Lista de Chequeo Normativa (Resolución 1263 de 2018)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Object.entries(checklists).map(([titulo, items]) => (
            <div
              key={titulo}
              className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-3.5"
            >
              <h4 className="text-xs font-black uppercase text-[#4b9e55] mb-2">{titulo}</h4>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#4a554c]">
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
          className="fixed inset-0 bg-black/65 grid place-items-center p-4 z-50"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-[#e2e8e2]">
              <h3 className="font-black text-[#253526] text-sm">
                {modalRep.tipo} · {modalRep.sector}
              </h3>
              <button
                type="button"
                onClick={() => setModalRep(null)}
                className="text-[#6b786e] hover:text-[#242424] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 text-xs space-y-2 leading-relaxed">
              {modalRep.foto_data_url ? (
                <img
                  src={modalRep.foto_data_url}
                  alt="Evidencia"
                  className="w-full max-h-60 object-cover rounded-lg mb-2"
                />
              ) : (
                <p className="text-[#6b786e]">Sin fotografía adjunta.</p>
              )}
              <div>
                <strong>Vigía:</strong> {modalRep.perfil}
              </div>
              <div>
                <strong>Fecha:</strong> {new Date(modalRep.created_at).toLocaleString('es-CO')}
              </div>
              <div>
                <strong>Coordenadas:</strong> {modalRep.lat}, {modalRep.lon} (±{modalRep.accuracy}{' '}
                m · Confiabilidad {modalRep.confiabilidad_gps})
              </div>
              <div>
                <strong>Prioridad:</strong> {modalRep.prioridad} · <strong>Filtro IA:</strong>{' '}
                {modalRep.ia_confidence_score}/100 ({modalRep.ia_detalle})
              </div>
              <div>
                <strong>Descripción:</strong>
                <p className="mt-1 text-[#4a554c]">{modalRep.descripcion}</p>
              </div>
              <div className="flex flex-wrap gap-2 pt-3">
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'validado');
                    setModalRep(null);
                  }}
                  className="inline-flex items-center gap-1 bg-[#4b9e55] text-white font-bold px-3 py-1.5 rounded-md cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Validar Expediente
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'en_inspeccion');
                    setModalRep(null);
                  }}
                  className="bg-[#ecb338] text-[#191612] font-bold px-3 py-1.5 rounded-md cursor-pointer"
                >
                  En inspección
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await cambiarEstado(modalRep, 'atendido');
                    setModalRep(null);
                  }}
                  className="border border-[#e2e8e2] text-[#253526] font-bold px-3 py-1.5 rounded-md cursor-pointer"
                >
                  Marcar Atendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
