import fs from 'fs';
import path from 'path';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/lib/AppContext';
import AppShell from '@/components/AppShell';
import type { ReglasCRA, SectorResumen } from '@/lib/types';

/* ------------------------------------------------------------------ */
/* Metadata                                                             */
/* ------------------------------------------------------------------ */
export const metadata: Metadata = {
  title: 'Vigía Manglar — Ciencia ciudadana · Atlántico',
  description:
    'Lo que ves en el manglar, cuéntalo aquí. Reportes ciudadanos georreferenciados con o sin internet para la C.R.A. Atlántico.',
  manifest: '/hackaton/manifest.webmanifest',
  icons: {
    icon: '/hackaton/brand/logos/favicon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#10293a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

/* ------------------------------------------------------------------ */
/* Data helpers (Server)                                                */
/* ------------------------------------------------------------------ */
function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------------ */
/* Root Layout                                                          */
/* ------------------------------------------------------------------ */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  const reglas = readJsonSafe<ReglasCRA | null>('apis_y_reglas_cra.json', null);
  const carbono = readJsonSafe<{ resumen_carbono?: { total_tC?: number } }>(
    'carbono_plan_validacion.json',
    {}
  );
  const carbonoTotal = carbono?.resumen_carbono?.total_tC || 125000;

  return (
    <html lang="es-CO" data-theme="claro">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=JetBrains+Mono:wght@400;600&family=Sora:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[var(--fondo)] text-[var(--tinta)]">
        <AppProvider
          sectoresIniciales={sectores}
          reglasIniciales={reglas}
          carbonoTotal={carbonoTotal}
        >
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
