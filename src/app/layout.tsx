import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vigías del Manglar — Atlántico C.R.A.',
  description:
    'Herramienta PWA Offline-First de ciencia ciudadana y monitoreo ambiental en tiempo real para los manglares del Atlántico.',
  manifest: '/hackaton/manifest.webmanifest',
  icons: {
    icon: '/hackaton/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#253526',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Lato:wght@400;700;900&family=Merriweather:ital,wght@0,400;0,700;1,400&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[#f5f6f4] text-[#242424]">
        {children}
      </body>
    </html>
  );
}
