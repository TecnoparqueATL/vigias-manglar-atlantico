'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { formatCodigoExpediente, formatCoordBrand, formatFechaBrand } from '@/lib/geo';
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

  const exportarPDF = async () => {
    try {
      const { jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFillColor(16, 41, 58);
      doc.rect(0, 0, 297, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(15);
      doc.text('Vigía Manglar — Reporte Consolidado de Ciencia Ciudadana', 14, 11);
      doc.setFontSize(9);
      doc.text(
        `Corporación Autónoma Regional del Atlántico (C.R.A.) · Generado: ${new Date().toLocaleString('es-CO')} · Total: ${reportes.length} registros`,
        14,
        18
      );

      autoTable(doc, {
        startY: 29,
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [22, 122, 114], textColor: 255, fontStyle: 'bold' },
        head: [['Expediente', 'Fecha', 'Sector', 'Categoría', 'Prioridad', 'Estado', 'Coordenadas', 'Descripción']],
        body: reportes.map((r) => [
          formatCodigoExpediente(r.local_id, r.remote_id),
          formatFechaBrand(r.created_at),
          r.sector,
          r.tipo,
          r.prioridad,
          r.estado_cra,
          formatCoordBrand(r.lat, r.lon),
          (r.descripcion || '').slice(0, 90),
        ]),
      });

      doc.save('reportes_manglar_atlantico.pdf');
      onNotify('Archivo PDF exportado.');
    } catch {
      onNotify('No fue posible generar el PDF.');
    }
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
      <button
        type="button"
        onClick={exportarPDF}
        className="min-h-[48px] inline-flex items-center gap-2 bg-[var(--superficie)] hover:border-rose-600 text-[var(--tinta)] border border-[var(--borde)] font-bold text-xs uppercase tracking-wide px-4 rounded-[12px] transition cursor-pointer"
      >
        <FileText className="w-4 h-4 text-rose-700" strokeWidth={2} />
        Exportar PDF
      </button>
    </div>
  );
}
