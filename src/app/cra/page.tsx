// /hackaton/cra  →  Panel de control C.R.A. (Server Component wrapper)
import fs from 'fs';
import path from 'path';
import type { ReglasCRA, SectorResumen } from '@/lib/types';
import CRAView from './CRAView';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export default function PageCRA() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  const reglas = readJsonSafe<ReglasCRA | null>('apis_y_reglas_cra.json', null);
  return <CRAView sectores={sectores} reglas={reglas} />;
}
