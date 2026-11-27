import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { resolveDatosDir } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CAPAS_MAP: Record<string, string> = {
  manglar: 'manglar_probable_2025.geojson',
  prioridades: 'prioridades_conservacion_manglar.geojson',
  cambios: 'cambios_confirmados.geojson',
  riesgo: 'parches_riesgo.geojson',
  seco: 'parches_seco_2026.geojson',
  sectores: 'sectores_resumen.json',
  series: 'series_temporales.json',
  carbono: 'carbono_plan_validacion.json',
  reglas: 'apis_y_reglas_cra.json',
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ capa: string }> }
) {
  try {
    const { capa } = await context.params;
    const fileName = CAPAS_MAP[capa];
    if (!fileName) {
      return NextResponse.json(
        { ok: false, error: 'Capa no encontrada', capas_disponibles: Object.keys(CAPAS_MAP) },
        { status: 404 }
      );
    }
    const dir = resolveDatosDir();
    if (!dir) {
      return NextResponse.json({ ok: false, error: 'Directorio de datos C.R.A. no disponible' }, { status: 503 });
    }
    const filePath = path.join(dir, fileName);
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ ok: false, error: `Archivo ${fileName} no encontrado` }, { status: 404 });
    }

    const content = fs.readFileSync(filePath, 'utf8');
    const isGeo = fileName.endsWith('.geojson');
    return new NextResponse(content, {
      status: 200,
      headers: {
        'Content-Type': isGeo ? 'application/geo+json; charset=utf-8' : 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
