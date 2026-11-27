'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Database, Home, Map as MapIcon, MapPin } from 'lucide-react';
import IndicadorConexion from './IndicadorConexion';
import { useApp } from '@/lib/AppContext';

const RUTAS = [
  { key: 'inicio', href: '/', label: 'Inicio', icon: Home },
  { key: 'reporte', href: '/reporte', label: 'Reportar', icon: MapPin },
  { key: 'mapa', href: '/mapa', label: 'Mapa', icon: MapIcon },
  { key: 'cra', href: '/cra', label: 'Panel C.R.A.', icon: Database },
] as const;

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const { toasts, pendingCount, sincronizarPendientes } = useApp();

  const cleanPath = pathname.replace(/^\/hackaton/, '') || '/';
  const activeKey =
    cleanPath === '/'
      ? 'inicio'
      : cleanPath.startsWith('/reporte')
        ? 'reporte'
        : cleanPath.startsWith('/mapa')
          ? 'mapa'
          : cleanPath.startsWith('/cra')
            ? 'cra'
            : 'inicio';

  return (
    <>
      <header className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] border-b border-white/10 sticky top-0 z-[1100]">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <Link href="/" className="flex items-center">
            <img
              src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
              alt="Vigía Manglar — Ciencia ciudadana · Atlántico"
              className="h-10 sm:h-11 w-auto"
            />
          </Link>

          <div className="flex items-center gap-3 flex-wrap">
            <nav className="flex items-center gap-1.5" role="tablist">
              {RUTAS.map(({ key, href, label, icon: Icon }) => {
                const isActive = activeKey === key;
                return (
                  <Link
                    key={key}
                    href={href}
                    role="tab"
                    aria-selected={isActive}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-sm font-semibold min-h-[40px] transition-colors ${
                      isActive
                        ? 'bg-[var(--cienaga)] text-[var(--mangle-blanco)]'
                        : 'text-[var(--mangle-blanco)]/70 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={2} />
                    <span className="hidden sm:inline">{label}</span>
                  </Link>
                );
              })}
            </nav>

            <IndicadorConexion pendingCount={pendingCount} onSync={sincronizarPendientes} />
          </div>
        </div>
      </header>

      <main id="main-workspace" className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 space-y-6">
        {children}
      </main>

      {activeKey !== 'reporte' && (
        <Link
          href="/reporte"
          className="fixed bottom-5 left-5 z-40 min-h-[48px] inline-flex items-center gap-2 bg-[var(--acento)] text-[var(--sobre-acento)] font-bold text-sm px-5 rounded-full"
          style={{ boxShadow: 'var(--sombra-hoja)' }}
        >
          <MapPin className="w-5 h-5" strokeWidth={2} />
          Reportar
        </Link>
      )}

      <footer className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)]/80 border-t-4 border-[var(--cienaga)]">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between flex-wrap gap-4">
          <img
            src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
            alt="Vigía Manglar"
            className="h-9 w-auto"
          />
          <span className="cuerpo-chico">
            Datos C.R.A. (2015–2026) · Open-Meteo · OpenStreetMap
          </span>
        </div>
      </footer>

      <div className="fixed bottom-5 right-5 flex flex-col gap-2 z-50" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] px-4 py-3 rounded-[12px] cuerpo-chico font-bold border-l-4 max-w-xs ${
              t.variant === 'warn'
                ? 'border-l-[var(--sol-caribe)]'
                : t.variant === 'err'
                  ? 'border-l-[var(--mangle-rojo)]'
                  : 'border-l-[var(--cienaga)]'
            }`}
            style={{ boxShadow: 'var(--sombra-hoja)' }}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </>
  );
}
