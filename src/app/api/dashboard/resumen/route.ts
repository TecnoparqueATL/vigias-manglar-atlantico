import { NextResponse } from 'next/server';
import { getSectores, listReportes } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [reportes, sectores] = await Promise.all([listReportes({ limit: 1000 }), getSectores()]);
    const porEstado: Record<string, number> = {};
    const porSector: Record<string, number> = {};
    const porCategoria: Record<string, number> = {};

    for (const r of reportes) {
      const est = r.estado_expediente || 'recibido';
      porEstado[est] = (porEstado[est] || 0) + 1;
      const sk = r.sector_id || 'fuera_de_zona';
      porSector[sk] = (porSector[sk] || 0) + 1;
      porCategoria[r.categoria] = (porCategoria[r.categoria] || 0) + 1;
    }

    return NextResponse.json({
      ok: true,
      totales: {
        reportes: reportes.length,
        validados: porEstado.validado || 0,
        en_inspeccion: porEstado.en_inspeccion || 0,
        atendidos: porEstado.atendido || 0,
        descartados: porEstado.descartado || 0,
        hectareas_manglar_atlantico: 774.8,
        carbono_azul_tc: 125000,
      },
      por_estado: porEstado,
      por_sector: porSector,
      por_categoria: porCategoria,
      sectores,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
