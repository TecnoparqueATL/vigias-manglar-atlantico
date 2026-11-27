import { NextResponse } from 'next/server';
import { getSensoresSimulados } from '@/lib/sensores';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const sensores = getSensoresSimulados();
  return NextResponse.json({
    ok: true,
    servicio: 'Red de Sensores IoT C.R.A. — Monitoreo de Manglares del Atlántico',
    total: sensores.length,
    parametros_medidos: [
      'salinidad_ppt',
      'temperatura_agua_c',
      'ph',
      'conductividad_ms_cm',
      'solidos_totales_disueltos_ppm',
      'oxigeno_disuelto_mg_l'
    ],
    timestamp: new Date().toISOString(),
    sensores,
  });
}
