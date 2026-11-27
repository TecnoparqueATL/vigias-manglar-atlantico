'use client';

import { useEffect } from 'react';
import { ArrowDown } from 'lucide-react';

const SECCIONES = [
  { id: 'cifras', label: 'Cifras' },
  { id: 'como-funciona', label: 'Cómo funciona' },
  { id: 'sectores', label: 'Sectores' },
  { id: 'poblacion', label: 'Comunidades' },
  { id: 'monitoreo-vivo', label: 'Mapa de calor' },
  { id: 'datos-abiertos', label: 'Datos abiertos' },
];

export default function LandingAnimations() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.reveal-section'));
    if (!els.length) return;

    if (typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    els.forEach((el) => observer.observe(el));

    // Seguridad: revelar elementos ya visibles arriba en caso de carga inicial rápida
    const fallback = setTimeout(() => {
      els.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 1.15) {
          el.classList.add('is-visible');
        }
      });
    }, 150);

    return () => {
      clearTimeout(fallback);
      observer.disconnect();
    };
  }, []);

  const irASeccion = (id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <nav
      aria-label="Navegación rápida de secciones"
      className="flex items-center gap-2 overflow-x-auto py-1 -mx-1 px-1"
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--tinta-suave)] shrink-0 mr-1">
        <ArrowDown className="w-3.5 h-3.5 text-[var(--acento)]" />
        Explorar:
      </span>
      {SECCIONES.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => irASeccion(s.id)}
          className="px-3 py-1.5 rounded-full text-xs font-semibold border border-[var(--borde)] bg-[var(--superficie)] text-[var(--tinta)] hover:border-[var(--acento)] hover:text-[var(--acento)] transition cursor-pointer shrink-0"
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}
