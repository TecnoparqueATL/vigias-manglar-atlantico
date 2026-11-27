import type { Metadata, Viewport } from 'next';
import './globals.css';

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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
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
        {children}
      </body>
    </html>
  );
}
