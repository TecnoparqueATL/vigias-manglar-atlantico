// /hackaton  ->  Landing principal de Vigía Manglar (Server Component)
import fs from 'fs';
import path from 'path';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import DatosAbiertosPublicos from '@/components/DatosAbiertosPublicos';
import LandingAnimations from '@/components/LandingAnimations';
import LandingMetricasYMapa from '@/components/LandingMetricasYMapa';
import type { SectorResumen } from '@/lib/types';

const DISPLAY = 'font-[family-name:var(--font-display)]';
const MONO = 'font-[family-name:var(--font-mono)]';

function readJsonSafe<T>(relPath: string, fallback: T): T {
  try {
    const full = path.join(process.cwd(), 'datos', 'procesados', relPath);
    return JSON.parse(fs.readFileSync(full, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

interface MunicipioManglar {
  municipio: string;
  subregion: string;
  zonaManglar: string;
  habitantes: number;
  mujeres: number;
  hombres: number;
}

const MUNICIPIOS_MANGLAR_2025: MunicipioManglar[] = [
  {
    municipio: 'Barranquilla (Distrito)',
    subregion: 'Metropolitana / Litoral',
    zonaManglar: 'Sector 1 · Mallorquín – Bocas de Ceniza',
    habitantes: 1279344,
    mujeres: 662280,
    hombres: 617064,
  },
  {
    municipio: 'Puerto Colombia',
    subregion: 'Metropolitana / Litoral',
    zonaManglar: 'Sector 2 · Balboa – Puerto Velero',
    habitantes: 64226,
    mujeres: 32682,
    hombres: 31544,
  },
  {
    municipio: 'Juan de Acosta',
    subregion: 'Subregión Costera',
    zonaManglar: 'Sector 3 · Santa Verónica – Salinas',
    habitantes: 24309,
    mujeres: 11826,
    hombres: 12483,
  },
  {
    municipio: 'Tubará',
    subregion: 'Subregión Costera',
    zonaManglar: 'Sector 3 · Caño Dulce – Playa Mendoza',
    habitantes: 20309,
    mujeres: 9876,
    hombres: 10433,
  },
  {
    municipio: 'Piojó',
    subregion: 'Subregión Costera',
    zonaManglar: 'Sector 4 · Astilleros – Galerazamba',
    habitantes: 7876,
    mujeres: 3791,
    hombres: 4085,
  },
];

const PASOS = [
  {
    n: '01',
    titulo: 'Toma la foto',
    texto:
      'Abre la cámara desde el celular y fotografía lo que ves: una tala, un relleno, basura, una quema o un animal herido. La foto queda con la hora y el lugar donde la tomaste.',
    img: '/hackaton/images/landing/paso-foto.jpg',
    alt: 'Manos sosteniendo un celular para fotografiar raíces de mangle rojo en la orilla de una ciénaga',
  },
  {
    n: '02',
    titulo: 'Marca el lugar',
    texto:
      'El GPS ubica el reporte y lo cruza con los polígonos de conservación de la C.R.A. Así sabemos en qué sector está y qué prioridad tiene, antes de que llegue a un inspector.',
    img: '/hackaton/images/landing/paso-mapa.jpg',
    alt: 'Vista aérea de canales de marea y lagunas rodeados de manglar en el Caribe colombiano',
  },
  {
    n: '03',
    titulo: 'Envía el reporte',
    texto:
      'Sin internet, guardamos tu reporte y lo enviamos cuando vuelva la señal. La C.R.A. lo recibe en su panel con un código para citarlo en un expediente.',
    img: '/hackaton/images/landing/paso-comunidad.jpg',
    alt: 'Estudiantes y una docente caminan por una pasarela de madera entre manglares',
  },
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-[var(--acento)]">
      {children}
    </p>
  );
}

export default function LandingPage() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);

  const cifras = [
    { valor: '774,8', unidad: 'ha', etiqueta: 'de manglar probable en el Atlántico' },
    { valor: String(sectores.length || 4), unidad: '', etiqueta: 'sectores bajo monitoreo satelital' },
    { valor: '3 341', unidad: '', etiqueta: 'polígonos de prioridad sobre el manglar' },
    { valor: '125 000', unidad: 'tC', etiqueta: 'de carbono azul almacenado' },
  ];

  const totalLitoral = MUNICIPIOS_MANGLAR_2025.reduce((acc, m) => acc + m.habitantes, 0);

  return (
    <div className="space-y-24 pb-8">
      {/* Portada */}
      <section className="relative overflow-hidden rounded-[12px] bg-[var(--mangle-negro)] animate-hero-in">
        <img
          src="/hackaton/images/landing/hero-manglar.jpg"
          alt="Raíces de mangle rojo sobre agua quieta al amanecer en la costa Caribe del Atlántico"
          width={2400}
          height={1350}
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(16,41,58,0.88) 0%, rgba(16,41,58,0.62) 42%, rgba(16,41,58,0.08) 100%)',
          }}
        />

        <div className="relative flex min-h-[560px] flex-col justify-center px-6 py-16 sm:px-12 lg:min-h-[640px] lg:px-16">
          <p className="text-[13px] font-bold uppercase tracking-[0.16em] text-[var(--cienaga)]">
            Ciencia ciudadana · Atlántico
          </p>
          <h1
            className={`${DISPLAY} mt-5 max-w-2xl text-[40px] font-bold leading-[1.04] tracking-tight text-[var(--mangle-blanco)] sm:text-[56px] lg:text-[68px]`}
          >
            Lo que ves en el manglar, cuéntalo aquí
          </h1>
          <p className="mt-6 max-w-xl text-[18px] leading-[28px] text-[var(--mangle-blanco)]/85">
            Toma la foto, marca el lugar y envía el reporte. Si no hay señal, lo guardamos y lo
            enviamos cuando vuelva. La Corporación Autónoma Regional del Atlántico lo recibe y lo
            revisa.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Link
              href="/reporte"
              className="inline-flex min-h-[52px] items-center gap-2 rounded-[12px] bg-[var(--cienaga)] px-7 text-[16px] font-bold text-[var(--mangle-negro)] transition hover:brightness-110"
            >
              Hacer un reporte
              <ArrowRight className="h-5 w-5" strokeWidth={2} />
            </Link>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-1.5 text-[16px] font-bold text-[var(--mangle-blanco)] underline decoration-white/40 underline-offset-[6px] transition hover:decoration-[var(--cienaga)]"
            >
              Ver el mapa del manglar
              <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>
        </div>
      </section>

      {/* Cifras */}
      <LandingAnimations />

      <section id="cifras" aria-label="Cifras del manglar del Atlántico" className="reveal-section scroll-mt-24">
        <dl className="grid grid-cols-2 border-y border-[var(--borde)] lg:grid-cols-4">
          {cifras.map((c, i) => (
            <div
              key={c.etiqueta}
              className={`px-2 py-8 sm:px-6 ${
                i > 0 ? 'lg:border-l lg:border-[var(--borde)]' : ''
              } ${i % 2 === 1 ? 'border-l border-[var(--borde)] lg:border-l' : ''} ${
                i > 1 ? 'border-t border-[var(--borde)] lg:border-t-0' : ''
              }`}
            >
              <dd
                className={`${DISPLAY} text-[36px] font-bold leading-none tracking-tight text-[var(--tinta)] sm:text-[44px]`}
              >
                {c.valor}
                {c.unidad && (
                  <span className="ml-1.5 text-[18px] font-normal text-[var(--tinta-suave)]">
                    {c.unidad}
                  </span>
                )}
              </dd>
              <dt className="mt-3 max-w-[220px] text-[15px] leading-[22px] text-[var(--tinta-suave)]">
                {c.etiqueta}
              </dt>
            </div>
          ))}
        </dl>
      </section>

      {/* Cómo funciona */}
      <section id="como-funciona" className="space-y-16 reveal-section scroll-mt-24">
        <div className="max-w-2xl space-y-3">
          <Eyebrow>Cómo funciona</Eyebrow>
          <h2
            className={`${DISPLAY} text-[30px] font-bold leading-[1.1] tracking-tight text-[var(--tinta)] sm:text-[40px]`}
          >
            Tres pasos, desde el sendero
          </h2>
          <p className="text-[17px] leading-[26px] text-[var(--tinta-suave)]">
            Pescadores, colegios y turistas reportan igual. También se puede enviar un mensaje de
            texto desde un celular básico.
          </p>
        </div>

        <div className="space-y-20">
          {PASOS.map((p, i) => (
            <article
              key={p.n}
              className="grid items-center gap-8 md:grid-cols-2 md:gap-14"
            >
              <div className={i % 2 === 1 ? 'md:order-2' : ''}>
                <img
                  src={p.img}
                  alt={p.alt}
                  width={1600}
                  height={1200}
                  loading="lazy"
                  className="aspect-[4/3] w-full rounded-[6px] object-cover"
                />
              </div>
              <div className={`space-y-4 ${i % 2 === 1 ? 'md:order-1' : ''}`}>
                <span className={`${MONO} text-[14px] font-semibold text-[var(--acento)]`}>
                  {p.n}
                </span>
                <h3
                  className={`${DISPLAY} text-[28px] font-bold leading-tight tracking-tight text-[var(--tinta)] sm:text-[34px]`}
                >
                  {p.titulo}
                </h3>
                <p className="max-w-md text-[17px] leading-[27px] text-[var(--tinta-suave)]">
                  {p.texto}
                </p>
              </div>
            </article>
          ))}
        </div>

        <div>
          <Link
            href="/reporte"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[12px] bg-[var(--acento)] px-6 text-[16px] font-bold text-[var(--sobre-acento)] transition hover:brightness-110"
          >
            Empezar un reporte
            <ArrowRight className="h-5 w-5" strokeWidth={2} />
          </Link>
        </div>
      </section>

      {/* Sectores */}
      {sectores.length > 0 && (
        <section id="sectores" className="grid gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16 reveal-section scroll-mt-24">
          <div className="space-y-4 lg:sticky lg:top-28 lg:self-start">
            <Eyebrow>Territorio</Eyebrow>
            <h2
              className={`${DISPLAY} text-[30px] font-bold leading-[1.1] tracking-tight text-[var(--tinta)] sm:text-[40px]`}
            >
              Cuatro sectores del litoral atlanticense
            </h2>
            <p className="max-w-sm text-[17px] leading-[26px] text-[var(--tinta-suave)]">
              Del Río Magdalena a la Ciénaga del Totumo, la C.R.A. sigue el manglar con imágenes
              Sentinel-2 desde 2015.
            </p>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-1.5 text-[16px] font-bold text-[var(--acento)] underline underline-offset-[6px]"
            >
              Ver los sectores en el mapa
              <ArrowUpRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>

          <ol className="border-t border-[var(--borde)]">
            {sectores.map((s) => (
              <li
                key={s.zona}
                className="grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-1 border-b border-[var(--borde)] py-6 sm:grid-cols-[auto_1fr_auto]"
              >
                <span className={`${MONO} text-[14px] font-semibold text-[var(--acento)]`}>
                  S{s.zona}
                </span>
                <h3
                  className={`${DISPLAY} text-[20px] font-semibold leading-snug text-[var(--tinta)]`}
                >
                  {s.sector}
                </h3>
                <p
                  className={`${MONO} col-start-2 text-[13px] text-[var(--tinta-suave)] sm:col-start-3 sm:text-right`}
                >
                  {s.referencia_ha.toLocaleString('es-CO')} ha · dosel {s.altura_mediana_m} m
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* Comunidades */}
      <section id="poblacion" className="space-y-10 reveal-section scroll-mt-24">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
          <div className="space-y-4">
            <Eyebrow>Comunidades</Eyebrow>
            <h2
              className={`${DISPLAY} text-[30px] font-bold leading-[1.1] tracking-tight text-[var(--tinta)] sm:text-[40px]`}
            >
              Quiénes viven junto al manglar
            </h2>
          </div>
          <div className="space-y-4 text-[17px] leading-[26px] text-[var(--tinta-suave)]">
            <p>
              En los cinco municipios con litoral y manglar viven{' '}
              <strong className="text-[var(--tinta)]">
                {totalLitoral.toLocaleString('es-CO')} personas
              </strong>
              , el 48,7 % de las 2.865.034 que tiene el departamento en 2025. Son pescadores,
              vecinos de los corregimientos y familias que dependen de la ciénaga.
            </p>
            <p className="text-[15px] leading-[22px]">
              Fuentes:{' '}
              <a
                href="https://telencuestas.com/censos-de-poblacion/colombia/2025/atlantico"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--acento)] underline underline-offset-4"
              >
                Censo DANE / Telencuestas 2025
              </a>{' '}
              y{' '}
              <a
                href="https://www.atlantico.gov.co/index.php/anuarios-estadisticos/28365-anuario-estadistico-2025"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[var(--acento)] underline underline-offset-4"
              >
                Anuario Estadístico 2025
              </a>
              .
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-y border-[var(--borde)] text-[13px] font-bold uppercase tracking-[0.1em] text-[var(--tinta-suave)]">
                <th className="py-3 pr-4 font-bold">Municipio</th>
                <th className="py-3 pr-4 font-bold">Sector de manglar</th>
                <th className="py-3 pr-4 text-right font-bold">Habitantes</th>
                <th className="py-3 text-right font-bold">Mujeres / Hombres</th>
              </tr>
            </thead>
            <tbody>
              {MUNICIPIOS_MANGLAR_2025.map((m) => (
                <tr key={m.municipio} className="border-b border-[var(--borde)]">
                  <td className="py-4 pr-4">
                    <div className="text-[16px] font-bold text-[var(--tinta)]">{m.municipio}</div>
                    <div className="text-[14px] text-[var(--tinta-suave)]">{m.subregion}</div>
                  </td>
                  <td className="py-4 pr-4 text-[15px] text-[var(--tinta-suave)]">
                    {m.zonaManglar}
                  </td>
                  <td
                    className={`${MONO} py-4 pr-4 text-right text-[15px] font-semibold text-[var(--tinta)]`}
                  >
                    {m.habitantes.toLocaleString('es-CO')}
                  </td>
                  <td
                    className={`${MONO} py-4 text-right text-[13px] text-[var(--tinta-suave)]`}
                  >
                    {m.mujeres.toLocaleString('es-CO')} / {m.hombres.toLocaleString('es-CO')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Métricas en vivo + mapa de calor */}
      <div id="monitoreo-vivo" className="reveal-section scroll-mt-24"><LandingMetricasYMapa /></div>

      {/* Datos abiertos */}
      <div className="reveal-section scroll-mt-24"><DatosAbiertosPublicos /></div>

      {/* Cierre */}
      <section className="relative overflow-hidden rounded-[12px] bg-[var(--mangle-negro)] px-6 py-16 sm:px-12 lg:px-16 reveal-section">
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 120"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-24 w-full opacity-60"
        >
          <path
            d="M0 70 Q 75 40 150 70 T 300 70 T 450 70 T 600 70 T 750 70 T 900 70 T 1050 70 T 1200 70"
            fill="none"
            stroke="var(--cienaga)"
            strokeWidth="2"
          />
          <path
            d="M0 95 Q 75 65 150 95 T 300 95 T 450 95 T 600 95 T 750 95 T 900 95 T 1050 95 T 1200 95"
            fill="none"
            stroke="var(--cienaga)"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
        </svg>
        <div className="relative max-w-2xl space-y-5">
          <h2
            className={`${DISPLAY} text-[30px] font-bold leading-[1.1] tracking-tight text-[var(--mangle-blanco)] sm:text-[42px]`}
          >
            Si ves algo en el manglar, repórtalo hoy
          </h2>
          <p className="text-[17px] leading-[26px] text-[var(--mangle-blanco)]/80">
            Un reporte con foto y ubicación le sirve a la C.R.A. para llegar más rápido. No
            necesitas cuenta ni conexión en el momento.
          </p>
          <Link
            href="/reporte"
            className="inline-flex min-h-[52px] items-center gap-2 rounded-[12px] bg-[var(--cienaga)] px-7 text-[16px] font-bold text-[var(--mangle-negro)] transition hover:brightness-110"
          >
            Hacer un reporte
            <ArrowRight className="h-5 w-5" strokeWidth={2} />
          </Link>
        </div>
      </section>
    </div>
  );
}
