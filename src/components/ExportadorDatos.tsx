'use client';

import { Download, FileSpreadsheet } from 'lucide-react';
import type { ReporteCiudadano } from '@/lib/types';

interface ExportadorDatosProps {
  reportes: ReporteCiudadano[];
  onNotify: (msg: string) => void;
}

function descargarArchivo(nombre: string, contenido: string, mime: string) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ExportadorDatos({ reportes, onNotify }: ExportadorDatosProps) {
  const exportarGeoJSON = () => {
    const fc = {
      type: 'FeatureCollection',
      features: reportes.map((r) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [r.lon, r.lat] },
        properties: {
          id: r.local_id,
          fecha: r.created_at,
          tipo: r.tipo,
          perfil: r.perfil,
          sector: r.sector,
          prioridad: r.prioridad,
          precision_m: r.accuracy,
          confiabilidad_gps: r.confiabilidad_gps,
          ia_score: r.ia_confidence_score,
          estado_cra: r.estado_cra,
          descripcion: r.descripcion,
        },
      })),
    };
    descargarArchivo(
      'reportes_manglar_atlantico.geojson',
      JSON.stringify(fc, null, 2),
      'application/geo+json'
    );
    onNotify('Archivo GeoJSON exportado.');
  };

  const exportarCSV = () => {
    const cols: Array<keyof ReporteCiudadano> = [
      'local_id',
      'created_at',
      'sector',
      'prioridad',
      'tipo',
      'perfil',
      'lat',
      'lon',
      'accuracy',
      'confiabilidad_gps',
      'ia_confidence_score',
      'estado_cra',
      'sync_status',
      'descripcion',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      cols.join(','),
      ...reportes.map((r) => cols.map((c) => esc(r[c])).join(',')),
    ];
    descargarArchivo(
      'reportes_manglar_atlantico.csv',
      '\uFEFF' + lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    onNotify('Archivo CSV (datos.gov.co) exportado.');
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        onClick={exportarGeoJSON}
        className="min-h-[48px] inline-flex items-center gap-2 bg-[var(--acento)] hover:opacity-95 text-[var(--sobre-acento)] font-bold text-xs uppercase tracking-wide px-4 rounded-[12px] transition cursor-pointer"
      >
        <Download className="w-4 h-4" strokeWidth={2} />
        Exportar datos (GeoJSON)
      </button>
      <button
        type="button"
        onClick={exportarCSV}
        className="min-h-[48px] inline-flex items-center gap-2 bg-[var(--superficie)] hover:border-[var(--acento)] text-[var(--tinta)] border border-[var(--borde)] font-bold text-xs uppercase tracking-wide px-4 rounded-[12px] transition cursor-pointer"
      >
        <FileSpreadsheet className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
        Exportar CSV
      </button>
    </div>
  );
}
