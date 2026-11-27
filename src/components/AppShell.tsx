'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Camera,
  ClipboardCheck,
  Home,
  Map as MapIcon,
  MapPin,
  Trees,
} from 'lucide-react';
import IndicadorConexion from './IndicadorConexion';
import InstallPWAButton from './InstallPWAButton';
import { useApp } from '@/lib/AppContext';

const RUTAS = [
  { key: 'inicio', href: '/', label: 'Inicio', icon: Home },
  { key: 'reporte', href: '/reporte', label: 'Reportar', icon: Camera },
  { key: 'mapa', href: '/mapa', label: 'Mapa', icon: MapIcon },
  { key: 'cra', href: '/cra', label: 'Panel C.R.A.', icon: ClipboardCheck },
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
      {/* Header Institucional Unificado y Responsivo */}
      <header className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] border-b-2 border-[var(--cienaga)] sticky top-0 z-[1100] shadow-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 sm:py-3 flex items-center justify-between gap-2">
          {/* Logo y Marca */}
          <Link href="/" className="flex items-center gap-2 sm:gap-3 group shrink-0">
            <img
              src="/hackaton/brand/logos/vigia-simbolo.svg"
              alt="Vigía Manglar"
              className="h-8 w-8 sm:h-9 sm:w-9 transition group-hover:scale-105"
            />
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="font-heading font-black tracking-tight text-base sm:text-lg text-white">
                  Vigía Manglar
                </span>
                <span className="text-[10px] bg-[var(--acento)]/25 text-[var(--cienaga)] px-2 py-0.5 rounded-full font-mono font-bold border border-[var(--acento)]/30 hidden xs:inline-block">
                  C.R.A.
                </span>
              </div>
              <p className="hidden md:block text-[11px] text-[var(--mangle-blanco)]/70">
                Monitoreo satelital y telemetría de manglares del Atlántico
              </p>
            </div>
          </Link>

          {/* Navegación Desktop y Estado de Red */}
          <div className="flex items-center gap-2 sm:gap-3">
            <InstallPWAButton />
            <IndicadorConexion pendingCount={pendingCount} onSync={sincronizarPendientes} />

            <nav className="hidden md:flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10" role="tablist">
              {RUTAS.map(({ key, href, label, icon: Icon }) => {
                const isActive = activeKey === key;
                return (
                  <Link
                    key={key}
                    href={href}
                    role="tab"
                    aria-selected={isActive}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[var(--acento)] text-white shadow-sm'
                        : 'text-[var(--mangle-blanco)]/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* Contenedor Principal con espacio inferior en móvil para la barra de navegación */}
      <main id="main-workspace" className="flex-1 max-w-7xl mx-auto w-full min-w-0 px-3 sm:px-4 py-4 sm:py-6 space-y-6 pb-24 md:pb-8">
        {children}
      </main>

      {/* BARRA DE NAVEGACIÓN INFERIOR FIJA PARA MÓVILES (PWA Ergonomía con Pulgar) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--mangle-negro)]/95 backdrop-blur-lg border-t border-white/15 px-2 py-1 flex items-center justify-around shadow-2xl safe-area-pb">
        <Link
          href="/"
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition ${
            activeKey === 'inicio'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={activeKey === 'inicio' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">Inicio</span>
        </Link>

        <Link
          href="/reporte"
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition ${
            activeKey === 'reporte'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <div className="relative">
            <Camera className="w-5 h-5" strokeWidth={activeKey === 'reporte' ? 2.5 : 2} />
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[var(--acento)] animate-pulse" />
          </div>
          <span className="text-[10px] uppercase tracking-wider font-semibold">Reportar</span>
        </Link>

        <Link
          href="/mapa"
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition ${
            activeKey === 'mapa'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <MapIcon className="w-5 h-5" strokeWidth={activeKey === 'mapa' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">Mapa</span>
        </Link>

        <Link
          href="/cra"
          className={`flex flex-col items-center gap-0.5 py-1 px-3 rounded-xl transition ${
            activeKey === 'cra'
              ? 'text-[var(--cienaga)] font-bold'
              : 'text-[var(--mangle-blanco)]/65 hover:text-white'
          }`}
        >
          <ClipboardCheck className="w-5 h-5" strokeWidth={activeKey === 'cra' ? 2.5 : 2} />
          <span className="text-[10px] uppercase tracking-wider font-semibold">C.R.A.</span>
        </Link>
      </nav>

      {/* Footer Institucional con margen inferior en móvil */}
      <footer className="bg-[var(--mangle-negro)] text-[var(--mangle-blanco)]/80 border-t-4 border-[var(--cienaga)] mb-14 md:mb-0">
        <div className="max-w-7xl mx-auto px-4 py-6 flex items-center justify-between flex-wrap gap-4">
          <img
            src="/hackaton/brand/logos/vigia-logo-oscuro.svg"
            alt="Vigía Manglar"
            className="h-8 sm:h-9 w-auto"
          />
          <span className="cuerpo-chico text-xs">
            Corporación Autónoma Regional del Atlántico (C.R.A.) · ManglarHack 2026
          </span>
        </div>
      </footer>

      {/* Notificaciones Toasts flotantes situadas arriba de la barra de navegación móvil */}
      <div className="fixed bottom-16 md:bottom-5 right-3 md:right-5 flex flex-col gap-2 z-50 max-w-[calc(100vw-24px)]" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] px-4 py-2.5 rounded-[12px] cuerpo-chico font-bold border-l-4 text-xs sm:text-sm shadow-lg ${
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
