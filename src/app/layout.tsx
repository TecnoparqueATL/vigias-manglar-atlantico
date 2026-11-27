import fs from 'fs';
import path from 'path';
import type { Metadata, Viewport } from 'next';
import 'leaflet/dist/leaflet.css';
import './globals.css';
import { AppProvider } from '@/lib/AppContext';
import AppShell from '@/components/AppShell';
import type { ReglasCRA, SectorResumen } from '@/lib/types';

/* ------------------------------------------------------------------ */
/* Metadata & SEO                                                       */
/* ------------------------------------------------------------------ */
export const metadata: Metadata = {
  metadataBase: new URL('https://gemini50.com'),
  title: {
    default: 'Vigía Manglar — Ciencia ciudadana · Atlántico',
    template: '%s | Vigía Manglar',
  },
  description:
    'Plataforma PWA offline-first de ciencia ciudadana y monitoreo IoT en tiempo real para proteger los manglares del departamento del Atlántico junto a la C.R.A.',
  keywords: [
    'Vigía Manglar',
    'manglares Atlántico',
    'C.R.A. Atlántico',
    'ciencia ciudadana',
    'carbono azul',
    'Ciénaga de Mallorquín',
    'Puerto Colombia',
    'Tubará',
    'Piojó',
    'monitoreo ambiental PWA',
  ],
  authors: [{ name: 'Vigía Manglar · ManglarHack Atlántico 2026' }],
  creator: 'Vigía Manglar',
  publisher: 'Corporación Autónoma Regional del Atlántico (C.R.A.)',
  manifest: '/hackaton/manifest.webmanifest',
  alternates: {
    canonical: 'https://gemini50.com/hackaton',
  },
  robots: {
    index: true,
    follow: true,
  },
  appleWebApp: {
    capable: true,
    title: 'Vigía Manglar',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/hackaton/brand/logos/favicon.svg', type: 'image/svg+xml' },
      { url: '/hackaton/brand/logos/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/hackaton/brand/logos/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/hackaton/brand/logos/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    url: 'https://gemini50.com/hackaton',
    siteName: 'Vigía Manglar',
    title: 'Vigía Manglar — Ciencia ciudadana y monitoreo de manglares del Atlántico',
    description:
      'Reporta amenazas o avistamientos en el manglar con o sin conexión a internet. Mapa satelital, validación IA, red IoT y datos abiertos C.R.A.',
    images: [
      {
        url: '/hackaton/images/hero-manglar.jpg',
        width: 1200,
        height: 630,
        alt: 'Vigía Manglar — Ecosistemas de manglar del Atlántico',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vigía Manglar — Ciencia ciudadana · Atlántico',
    description:
      'Lo que ves en el manglar, cuéntalo aquí. Reportes offline-first, mapa de calor y monitoreo IoT para la C.R.A.',
    images: ['/hackaton/images/hero-manglar.jpg'],
  },
};

export const viewport: Viewport = {
  themeColor: '#10293a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);
  const reglas = readJsonSafe<ReglasCRA | null>('apis_y_reglas_cra.json', null);
  const carbono = readJsonSafe<{ resumen_carbono?: { total_tC?: number } }>(
    'carbono_plan_validacion.json',
    {}
  );
  const carbonoTotal = carbono?.resumen_carbono?.total_tC || 125000;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Vigía Manglar',
    url: 'https://gemini50.com/hackaton',
    applicationCategory: 'EnvironmentalApplication',
    operatingSystem: 'Android, iOS, Web',
    inLanguage: 'es-CO',
    description:
      'Plataforma PWA offline-first de ciencia ciudadana y monitoreo IoT para la protección de los manglares del departamento del Atlántico.',
    provider: {
      '@type': 'Organization',
      name: 'Corporación Autónoma Regional del Atlántico (C.R.A.)',
    },
  };

  return (
    <html lang="es-CO" data-theme="claro">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=JetBrains+Mono:wght@400;600&family=Sora:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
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
