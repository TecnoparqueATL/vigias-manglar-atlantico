'use client';

import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { mapearReporteRemoto } from '@/lib/AppContext';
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

async function obtenerReportesSeguros(actuales: ReporteCiudadano[]): Promise<ReporteCiudadano[]> {
  if (actuales && actuales.length > 0) return actuales;
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/hackaton/api/reportes?limit=500', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json)
          ? json
          : Array.isArray(json.reportes)
          ? json.reportes
          : [];
        return items.map((r: Record<string, unknown>) => mapearReporteRemoto(r));
      }
    } catch {
      // Fallback
    }
  }
  return actuales || [];
}

export default function ExportadorDatos({ reportes, onNotify }: ExportadorDatosProps) {
  const exportarGeoJSON = async () => {
    const lista = await obtenerReportesSeguros(reportes);
    const fc = {
      type: 'FeatureCollection',
      features: lista.map((r) => ({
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
    onNotify(`Archivo GeoJSON exportado (${lista.length} registros).`);
  };

  const exportarCSV = async () => {
    const lista = await obtenerReportesSeguros(reportes);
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
      ...lista.map((r) => cols.map((c) => esc(r[c])).join(',')),
    ];
    descargarArchivo(
      'reportes_manglar_atlantico.csv',
      '\uFEFF' + lines.join('\n'),
      'text/csv;charset=utf-8'
    );
    onNotify(`Archivo CSV (datos.gov.co) exportado (${lista.length} registros).`);
  };

  const exportarPDF = async () => {
    try {
      const lista = await obtenerReportesSeguros(reportes);
      const { jsPDF } = await import('jspdf');
      const autoTableMod = await import('jspdf-autotable');
      const autoTable = autoTableMod.default;

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      // Cabecera institucional
      doc.setFillColor(16, 41, 58); // #10293A mangle-negro
      doc.rect(0, 0, pageW, 25, 'F');
      doc.setFillColor(22, 122, 114); // #167A72 cienaga accent strip
      doc.rect(0, 25, pageW, 2.2, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('VIGÍA MANGLAR — REPORTE CONSOLIDADO DE CIENCIA CIUDADANA', 14, 11.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(210, 232, 228);
      doc.text(
        'Corporación Autónoma Regional del Atlántico (C.R.A.) · Monitoreo Participativo de Manglares · Res. 1263 / 2018',
        14,
        19
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(`Generado: ${new Date().toLocaleString('es-CO')}`, pageW - 14, 12, { align: 'right' });
      doc.text(`Total registros: ${lista.length}`, pageW - 14, 18.5, { align: 'right' });

      // Tarjetas KPI resumen
      const totalAlta = lista.filter((r) => r.prioridad === 'ALTA').length;
      const totalValidados = lista.filter((r) =>
        ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
      ).length;
      const sectoresUnicos = new Set(lista.map((r) => r.sector).filter(Boolean)).size;

      const kpis = [
        { label: 'TOTAL REPORTES', val: String(lista.length), color: [16, 41, 58] as [number, number, number] },
        { label: 'PRIORIDAD ALTA', val: String(totalAlta), color: [185, 28, 28] as [number, number, number] },
        { label: 'EN GESTIÓN / VALIDADOS', val: String(totalValidados), color: [22, 122, 114] as [number, number, number] },
        { label: 'SECTORES REPORTADOS', val: String(sectoresUnicos), color: [15, 118, 110] as [number, number, number] },
      ];

      const cardW = (pageW - 28 - 12) / 4;
      kpis.forEach((k, idx) => {
        const x = 14 + idx * (cardW + 4);
        doc.setFillColor(246, 250, 248);
        doc.setDrawColor(214, 226, 222);
        doc.roundedRect(x, 31, cardW, 15, 2, 2, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(k.label, x + 4, 36.5);

        doc.setFontSize(13);
        doc.setTextColor(k.color[0], k.color[1], k.color[2]);
        doc.text(k.val, x + 4, 43);
      });

      if (lista.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(71, 85, 105);
        doc.text('No hay reportes registrados actualmente para exportar.', 14, 58);
      } else {
        autoTable(doc, {
          startY: 51,
          margin: { left: 14, right: 14, bottom: 16 },
          styles: {
            fontSize: 8,
            cellPadding: 2.8,
            lineColor: [226, 232, 240],
            lineWidth: 0.2,
            textColor: [30, 41, 59],
            valign: 'middle',
          },
          headStyles: {
            fillColor: [16, 41, 58],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            fontSize: 8,
          },
          alternateRowStyles: {
            fillColor: [248, 251, 250],
          },
          columnStyles: {
            0: { cellWidth: 27, fontStyle: 'bold' },
            1: { cellWidth: 27 },
            2: { cellWidth: 42 },
            3: { cellWidth: 34 },
            4: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
            5: { cellWidth: 22, halign: 'center' },
            6: { cellWidth: 36 },
            7: { cellWidth: 'auto' },
          },
          head: [['Expediente', 'Fecha', 'Sector', 'Categoría', 'Prioridad', 'Estado', 'Coordenadas', 'Descripción']],
          body: lista.map((r) => [
            formatCodigoExpediente(r.local_id, r.remote_id),
            formatFechaBrand(r.created_at),
            r.sector,
            r.tipo,
            r.prioridad,
            r.estado_cra,
            formatCoordBrand(r.lat, r.lon),
            (r.descripcion || 'Sin descripción').slice(0, 110),
          ]),
          didParseCell: (data) => {
            if (data.section === 'body' && data.column.index === 4) {
              const val = String(data.cell.raw || '');
              if (val === 'ALTA') {
                data.cell.styles.textColor = [185, 28, 28];
                data.cell.styles.fillColor = [254, 226, 226];
              } else if (val === 'MEDIA') {
                data.cell.styles.textColor = [180, 83, 9];
                data.cell.styles.fillColor = [254, 243, 199];
              } else {
                data.cell.styles.textColor = [21, 128, 61];
                data.cell.styles.fillColor = [220, 252, 231];
              }
            }
          },
        });
      }

      // Pie de página en todas las páginas
      const totalPages = doc.getNumberOfPages();
      for (let i = 1; i <= totalPages; i++) {
        doc.setPage(i);
        doc.setDrawColor(226, 232, 240);
        doc.line(14, pageH - 11, pageW - 14, pageH - 11);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          'Vigía Manglar · Datos abiertos estandarizados (datos.gov.co) · Atlántico, Colombia',
          14,
          pageH - 6.5
        );
        doc.text(`Página ${i} de ${totalPages}`, pageW - 14, pageH - 6.5, { align: 'right' });
      }

      doc.save('reportes_manglar_atlantico.pdf');
      onNotify(`PDF exportado (${lista.length} registros).`);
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
