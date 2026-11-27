import { NextRequest, NextResponse } from 'next/server';
import { listReportes } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvEscape(v: unknown): string {
  if (v == null) return '';
  const s = String(v).replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const reportes = await listReportes({
      sector: sp.get('sector'),
      estado: sp.get('estado'),
      limit: 1000,
    });

    const headers = [
      'id',
      'radicado_local',
      'fecha_utc',
      'latitud',
      'longitud',
      'precision_gps_m',
      'sector_id',
      'dentro_poligono_cra',
      'distancia_manglar_m',
      'prioridad',
      'severidad',
      'categoria',
      'descripcion',
      'perfil_actor',
      'institucion',
      'estado_expediente',
      'ia_score_confianza',
      'ia_es_manglar',
      'ia_es_spam',
      'ia_motivo',
    ];

    const lines = [headers.join(',')];
    for (const r of reportes) {
      lines.push(
        [
          r.id,
          r.radicado_local,
          r.timestamp_creacion,
          r.latitud,
          r.longitud,
          r.precision_gps,
          r.sector_id,
          r.dentro_poligono,
          r.distancia_manglar_m,
          r.prioridad,
          r.severidad,
          r.categoria,
          r.descripcion,
          r.perfil_actor,
          r.institucion,
          r.estado_expediente,
          r.ia_score_confianza,
          r.ia_es_manglar,
          r.ia_es_spam,
          r.ia_motivo,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    return new NextResponse('\uFEFF' + lines.join('\r\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="manglar_atlantico_reportes.csv"',
      },
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
