// /hackaton/reporte  ->  Solo formulario ciudadano de reporte
import fs from 'fs';
import path from 'path';
import type { SectorResumen } from '@/lib/types';
import ReportarView from './ReportarView';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export default function PageReporte() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  return <ReportarView sectores={sectores} />;
}
