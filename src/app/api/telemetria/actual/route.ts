import { NextRequest, NextResponse } from 'next/server';
import { getTelemetriaActual } from '@/lib/telemetria';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const force = sp.get('refresh') === '1' || sp.get('refresh') === 'true';
    const data = await getTelemetriaActual(force);
    const sectorParam = sp.get('sector');

    if (sectorParam) {
      const sec = data.sectores.find((s) => s.sector_id === sectorParam);
      if (!sec) {
        return NextResponse.json({ ok: false, error: 'Sector no encontrado' }, { status: 404 });
      }
      return NextResponse.json({
        ok: true,
        actualizado_at: data.actualizado_at,
        desde_cache: data.desde_cache,
        sector: sec,
      });
    }

    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 502 });
  }
}
