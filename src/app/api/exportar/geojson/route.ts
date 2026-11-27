import { NextRequest, NextResponse } from 'next/server';
import { listReportes } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const soloValidados = sp.get('solo_validados') === 'true' || sp.get('solo_validados') === '1';
    const reportes = await listReportes({
      sector: sp.get('sector'),
      estado: soloValidados ? 'validado' : sp.get('estado'),
      limit: 1000,
    });

    const fc = {
      type: 'FeatureCollection',
      name: 'manglar_atlantico_reportes_cra',
      crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:OGC:1.3:CRS84' } },
      generado_en: new Date().toISOString(),
      features: reportes.map((r) => ({
        type: 'Feature',
        properties: {
          id: r.id,
          radicado_local: r.radicado_local,
          fecha: r.timestamp_creacion,
          sector_id: r.sector_id,
          dentro_poligono: r.dentro_poligono,
          distancia_manglar_m: r.distancia_manglar_m,
          precision_gps_m: r.precision_gps,
          prioridad: r.prioridad,
          severidad: r.severidad,
          categoria: r.categoria,
          descripcion: r.descripcion,
          perfil_actor: r.perfil_actor,
          institucion: r.institucion,
          estado_expediente: r.estado_expediente,
          ia_score_confianza: r.ia_score_confianza,
          ia_es_manglar: r.ia_es_manglar,
          ia_es_spam: r.ia_es_spam,
          ia_motivo: r.ia_motivo,
        },
        geometry: {
          type: 'Point',
          coordinates: [Number(r.longitud), Number(r.latitud)],
        },
      })),
    };

    return new NextResponse(JSON.stringify(fc, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/geo+json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="manglar_atlantico_reportes.geojson"',
      },
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
