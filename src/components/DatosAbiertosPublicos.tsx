'use client';

import { Database, Download, FileJson, FileSpreadsheet } from 'lucide-react';
import { useApp } from '@/lib/AppContext';
import { getSensoresSimulados } from '@/lib/sensores';
import ExportadorDatos from './ExportadorDatos';

export default function DatosAbiertosPublicos() {
  const { reportes, notify } = useApp();

  const exportarSensoresCSV = async () => {
    let lista = getSensoresSimulados();
    try {
      const res = await fetch('/hackaton/api/sensores', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.sensores) && json.sensores.length > 0) {
          lista = json.sensores;
        }
      }
    } catch {}
    const cols = [
      'codigo', 'nombre', 'sector_nombre', 'lat', 'lon',
      'salinidad_ppt', 'temperatura_agua_c', 'ph',
      'conductividad_ms_cm', 'oxigeno_disuelto_mg_l', 'estado', 'ultima_lectura'
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      cols.join(','),
      ...lista.map((s) => cols.map((c) => esc((s as unknown as Record<string, unknown>)[c])).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sensores_iot_manglar_atlantico.csv';
    a.click();
    URL.revokeObjectURL(url);
    notify('Telemetría de sensores IoT (CSV) exportada.', 'ok');
  };

  return (
    <section
      id="datos-abiertos"
      className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[16px] p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div className="border-l-4 border-[var(--acento)] pl-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            <h2 className="titulo-1 text-[var(--tinta)]">Datos Abiertos · Vigía Manglar</h2>
          </div>
          <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
            Descarga libre y anonimizada de reportes ciudadanos y capas geoespaciales bajo estándar
            de datos abiertos (<b>datos.gov.co</b>). Actualmente hay{' '}
            <b className="text-[var(--tinta)]">{reportes.length}</b> registros disponibles.
          </p>
        </div>
      </div>

      {/* Exportación directa desde cliente (incluye offline/estado actual) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--borde)]">
        <ExportadorDatos reportes={reportes} onNotify={(m) => notify(m, 'ok')} />

        {/* Descarga directa desde API oficial */}
        <div className="flex items-center gap-2 flex-wrap">
          <a
            href="/hackaton/api/exportar/geojson"
            download="reportes_manglar_atlantico.geojson"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-[10px] border border-[var(--borde)] bg-[var(--fondo)] hover:border-[var(--acento)] text-xs font-bold text-[var(--tinta)] transition"
          >
            <FileJson className="w-4 h-4 text-[var(--cienaga)]" strokeWidth={2} />
            <span>API GeoJSON</span>
            <Download className="w-3.5 h-3.5 opacity-60" strokeWidth={2} />
          </a>
          <button
            type="button"
            onClick={exportarSensoresCSV}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-[10px] border border-[var(--borde)] bg-[var(--fondo)] hover:border-[var(--acento)] text-xs font-bold text-[var(--tinta)] transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700" strokeWidth={2} />
            <span>Sensores CSV</span>
            <Download className="w-3.5 h-3.5 opacity-60" strokeWidth={2} />
          </button>
          <a
            href="/hackaton/api/exportar/csv"
            download="reportes_manglar_atlantico.csv"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-[10px] border border-[var(--borde)] bg-[var(--fondo)] hover:border-[var(--acento)] text-xs font-bold text-[var(--tinta)] transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
            <span>API CSV</span>
            <Download className="w-3.5 h-3.5 opacity-60" strokeWidth={2} />
          </a>
        </div>
      </div>
    </section>
  );
}
