// /hackaton/mapa  →  Visor satelital de capas GeoJSON
// Server Component: lee JSON y pasa datos como props
import fs from 'fs';
import path from 'path';
import type { SectorResumen } from '@/lib/types';
import MapaView from './MapaView';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export default function PageMapa() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  const carbono = readJsonSafe<{ resumen_carbono?: { total_tC?: number } }>(
    'carbono_plan_validacion.json',
    {}
  );
  const carbonoTotal = carbono?.resumen_carbono?.total_tC || 125000;
  return <MapaView sectores={sectores} carbonoTotal={carbonoTotal} />;
}
