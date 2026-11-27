import { NextRequest, NextResponse } from 'next/server';
import { validarUbicacion } from '@/lib/geoespacial';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const lat = body.lat ?? body.latitud;
    const lon = body.lon ?? body.longitud ?? body.lng;
    const accuracy = (body.accuracy ?? body.precision_gps ?? body.precision_metros ?? null) as
      | number
      | string
      | null;
    const ajusteManual = Boolean(body.ajuste_manual ?? false);

    if (lat == null || lon == null) {
      return NextResponse.json({ ok: false, error: 'Se requieren lat y lon numéricos' }, { status: 400 });
    }

    const resultado = validarUbicacion(lat as number | string, lon as number | string, accuracy, ajusteManual);
    return NextResponse.json({ ok: true, ...resultado });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 400 });
  }
}
