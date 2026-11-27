import { NextResponse } from 'next/server';
import { ensureDb, getDbMode, listReportes } from '@/lib/db';
import { getSseClientCount } from '@/lib/sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDb();
    const reportes = await listReportes({ limit: 1000 });
    return NextResponse.json({
      ok: true,
      servicio: 'Vigías del Manglar Atlántico — Next.js Fullstack API',
      base_path: '/hackaton',
      db_mode: getDbMode(),
      reportes_totales: reportes.length,
      clientes_sse: getSseClientCount(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
