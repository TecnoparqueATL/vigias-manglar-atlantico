import { NextRequest, NextResponse } from 'next/server';
import { getReporteById, updateReporteEstado } from '@/lib/db';
import { broadcastEvento } from '@/lib/sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ESTADOS_VALIDOS = new Set(['recibido', 'validado', 'en_inspeccion', 'atendido', 'descartado']);

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const reporte = await getReporteById(id);
    if (!reporte) {
      return NextResponse.json({ ok: false, error: 'Reporte no encontrado' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, reporte });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;
    const estado = String(body.estado || body.estado_expediente || '')
      .trim()
      .toLowerCase();

    if (!ESTADOS_VALIDOS.has(estado)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Estado inválido',
          estados_validos: [...ESTADOS_VALIDOS],
        },
        { status: 400 }
      );
    }

    const notas = (body.notas_cra ?? body.notas ?? null) as string | null;
    const prioridad = (body.prioridad ?? null) as string | null;
    const actualizado = await updateReporteEstado(id, estado, notas, prioridad);
    if (!actualizado) {
      return NextResponse.json({ ok: false, error: 'Reporte no encontrado' }, { status: 404 });
    }

    broadcastEvento('cambio_estado', { reporte: actualizado });
    return NextResponse.json({ ok: true, reporte: actualizado });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
