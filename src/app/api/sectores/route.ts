import { NextResponse } from 'next/server';
import { getSectores } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sectores = await getSectores();
    return NextResponse.json({ ok: true, total: sectores.length, sectores });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
