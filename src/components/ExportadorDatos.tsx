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
        className="inline-flex items-center gap-1.5 bg-[#4b9e55] hover:bg-[#3ca348] text-white font-bold text-xs uppercase tracking-wide px-3.5 py-2 rounded-md transition cursor-pointer"
      >
        <Download className="w-4 h-4" />
        Exportar GeoJSON
      </button>
      <button
        type="button"
        onClick={exportarCSV}
        className="inline-flex items-center gap-1.5 bg-white hover:border-[#4b9e55] text-[#253526] border border-[#e2e8e2] font-bold text-xs uppercase tracking-wide px-3.5 py-2 rounded-md transition cursor-pointer"
      >
        <FileSpreadsheet className="w-4 h-4 text-[#4b9e55]" />
        Exportar CSV
      </button>
    </div>
  );
}
