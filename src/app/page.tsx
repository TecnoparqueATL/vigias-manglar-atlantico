import fs from 'fs';
import path from 'path';
import VigiasApp from '@/components/VigiasApp';
import type { ReglasCRA, SectorResumen } from '@/lib/types';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export default function HomePage() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  const reglas = readJsonSafe<ReglasCRA | null>('apis_y_reglas_cra.json', null);
  const carbono = readJsonSafe<{ resumen_carbono?: { total_tC?: number } }>(
    'carbono_plan_validacion.json',
    {}
  );

  return (
    <VigiasApp
      sectoresIniciales={sectores}
      reglasIniciales={reglas}
      carbonoTotal={carbono?.resumen_carbono?.total_tC || 125000}
    />
  );
}
