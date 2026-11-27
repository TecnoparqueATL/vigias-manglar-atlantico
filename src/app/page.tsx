// /hackaton  ->  Landing principal de Vigia Manglar (Server Component)
import fs from 'fs';
import path from 'path';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Camera,
  Database,
  ExternalLink,
  Layers,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  Sprout,
  Users,
  WifiOff,
} from 'lucide-react';
import DatosAbiertosPublicos from '@/components/DatosAbiertosPublicos';
import LandingMetricasYMapa from '@/components/LandingMetricasYMapa';
import type { SectorResumen } from '@/lib/types';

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

export default function LandingPage() {
  const sectores = readJsonSafe<SectorResumen[]>('sectores_resumen.json', []);

  const kpis = [
    { label: 'Sectores oficiales', value: `${sectores.length || 4}` },
    { label: 'Manglar probable', value: '774,8 ha' },
    { label: 'Carbono azul', value: '125 000 tC' },
    { label: 'Polígonos C.R.A.', value: '9 689' },
  ];

  const pasos = [
    {
      icon: Camera,
      titulo: '1. Captura en terreno sin internet',
      texto:
        'Toma evidencia fotográfica y captura coordenadas GNSS de alta precisión incluso en zonas sin cobertura celular.',
    },
    {
      icon: ShieldCheck,
      titulo: '2. Validación espacial e IA',
      texto:
        'Cruce automático contra los 9.689 polígonos de prioridades de la C.R.A., telemetría Open-Meteo y filtro anti-sabotaje DeepSeek Vision.',
    },
    {
      icon: Database,
      titulo: '3. Expediente y datos abiertos',
      texto:
        'Alertas en vivo para inspectores de la C.R.A. y descarga directa en GeoJSON y CSV estándar de datos.gov.co.',
    },
  ];

  const totalLitoral = MUNICIPIOS_MANGLAR_2025.reduce((acc, m) => acc + m.habitantes, 0);
  const totalCosterosSinDistrito = MUNICIPIOS_MANGLAR_2025.slice(1).reduce(
    (acc, m) => acc + m.habitantes,
    0
  );

  return (
    <div className="space-y-8">
      {/* Hero Landing */}
      <section className="relative overflow-hidden rounded-[16px] border border-[var(--borde)]">
        <img
          src="/hackaton/images/hero-manglar.jpg"
          alt="Manglar del departamento del Atlántico"
          className="w-full h-72 sm:h-96 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--mangle-negro)]/90 via-[var(--mangle-negro)]/45 to-transparent flex flex-col justify-end p-6 sm:p-10">
          <div className="flex items-center gap-2 mb-2">
            <Sprout className="w-5 h-5 text-[var(--cienaga)]" strokeWidth={2} />
            <span className="cuerpo-chico text-[var(--mangle-blanco)]/85 uppercase tracking-widest font-bold">
              Ciencia ciudadana · Corporación Autónoma Regional del Atlántico
            </span>
          </div>
          <h1 className="titulo-hero text-[var(--mangle-blanco)] leading-tight max-w-2xl">
            Lo que ves en el manglar, cuéntalo aquí
          </h1>
          <p className="text-[var(--mangle-blanco)]/85 text-sm sm:text-base max-w-2xl mt-3">
            Plataforma offline-first para monitorear y proteger en tiempo real los manglares del
            Atlántico. Funciona con o sin señal para pescadores, comunidades, colegios PRAE y
            turistas.
          </p>

          <div className="flex flex-wrap items-center gap-3 mt-6">
            <Link
              href="/reporte"
              className="inline-flex items-center gap-2 bg-[var(--acento)] text-[var(--sobre-acento)] font-bold text-sm px-5 py-3 rounded-[10px] min-h-[48px]"
            >
              <MapPin className="w-4 h-4" strokeWidth={2} />
              Hacer un reporte
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </Link>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-[var(--mangle-blanco)] font-semibold text-sm px-5 py-3 rounded-[10px] min-h-[48px] border border-white/25 backdrop-blur-sm"
            >
              <MapIcon className="w-4 h-4" strokeWidth={2} />
              Explorar mapa en vivo
            </Link>
            <Link
              href="/cra"
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 text-[var(--mangle-blanco)] font-semibold text-sm px-5 py-3 rounded-[10px] min-h-[48px] border border-white/20 backdrop-blur-sm"
            >
              <Database className="w-4 h-4" strokeWidth={2} />
              Panel C.R.A.
            </Link>
          </div>
        </div>
      </section>

      {/* KPIs oficiales */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 text-center"
          >
            <div className="titulo-2 text-[var(--acento)]">{item.value}</div>
            <div className="cuerpo-chico text-[var(--tinta-suave)] mt-1">{item.label}</div>
          </div>
        ))}
      </section>

      {/* Como funciona */}
      <section className="space-y-4">
        <div className="border-l-4 border-[var(--acento)] pl-4 flex items-center gap-2">
          <WifiOff className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
          <h2 className="titulo-1 text-[var(--tinta)]">Cómo protegemos el manglar en tiempo real</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {pasos.map(({ icon: Icon, titulo, texto }) => (
            <div
              key={titulo}
              className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[14px] p-5 space-y-2"
            >
              <div className="w-10 h-10 rounded-[10px] bg-[var(--cienaga)]/15 text-[var(--cienaga)] flex items-center justify-center">
                <Icon className="w-5 h-5" strokeWidth={2} />
              </div>
              <h3 className="font-bold text-base text-[var(--tinta)]">{titulo}</h3>
              <p className="cuerpo-chico text-[var(--tinta-suave)] leading-relaxed">{texto}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Sectores monitoreados */}
      {sectores.length > 0 && (
        <section className="space-y-4">
          <div className="border-l-4 border-[var(--cienaga)] pl-4 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[var(--cienaga)]" strokeWidth={2} />
              <h2 className="titulo-1 text-[var(--tinta)]">Sectores monitoreados del Atlántico</h2>
            </div>
            <Link
              href="/mapa"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--acento)] hover:underline"
            >
              Ver en el mapa
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {sectores.map((s) => (
              <div
                key={s.zona}
                className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex flex-col justify-between gap-2"
              >
                <div>
                  <span className="cuerpo-chico uppercase tracking-wider text-[var(--cienaga)] font-bold">
                    Sector {s.zona}
                  </span>
                  <h3 className="font-bold text-sm text-[var(--tinta)] mt-1">{s.sector}</h3>
                </div>
                <div className="pt-2 border-t border-[var(--borde)] flex items-center justify-between cuerpo-chico text-[var(--tinta-suave)]">
                  <span>{s.referencia_ha} ha</span>
                  <span>Dosel {s.altura_mediana_m} m</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Comunidades y poblacion cercana a los manglares (2025) */}
      <section className="space-y-4">
        <div className="border-l-4 border-[var(--acento)] pl-4 flex items-center justify-between flex-wrap gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
              <h2 className="titulo-1 text-[var(--tinta)]">
                Población cercana a los manglares (2025)
              </h2>
            </div>
            <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
              Comunidades del litoral atlanticense beneficiadas directamente por la protección y
              restauración de los ecosistemas de manglar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://telencuestas.com/censos-de-poblacion/colombia/2025/atlantico"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-[8px] border border-[var(--borde)] bg-[var(--superficie)] text-[var(--tinta)] hover:border-[var(--acento)]"
            >
              <span>Censo DANE / Telencuestas 2025</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
            </a>
            <a
              href="https://www.atlantico.gov.co/index.php/anuarios-estadisticos/28365-anuario-estadistico-2025"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-[8px] border border-[var(--borde)] bg-[var(--superficie)] text-[var(--tinta)] hover:border-[var(--acento)]"
            >
              <span>Anuario Estadístico 2025</span>
              <ExternalLink className="w-3.5 h-3.5" strokeWidth={2} />
            </a>
          </div>
        </div>

        {/* Resumen demográfico */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
            <span className="cuerpo-chico text-[var(--tinta-suave)] uppercase tracking-wider font-bold">
              Departamento del Atlántico (2025)
            </span>
            <div className="titulo-2 text-[var(--tinta)] font-mono mt-1">2.865.034 hab.</div>
            <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
              1.463.665 mujeres · 1.401.369 hombres
            </p>
          </div>

          <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
            <span className="cuerpo-chico text-[var(--cienaga)] uppercase tracking-wider font-bold">
              Municipios con litoral y manglar
            </span>
            <div className="titulo-2 text-[var(--acento)] font-mono mt-1">
              {totalLitoral.toLocaleString('es-CO')} hab.
            </div>
            <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
              48,7% de la población departamental en zona de influencia costera
            </p>
          </div>

          <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4">
            <span className="cuerpo-chico text-[var(--tinta-suave)] uppercase tracking-wider font-bold">
              Subregión Costera + Pto. Colombia
            </span>
            <div className="titulo-2 text-[var(--tinta)] font-mono mt-1">
              {totalCosterosSinDistrito.toLocaleString('es-CO')} hab.
            </div>
            <p className="cuerpo-chico text-[var(--tinta-suave)] mt-1">
              Pescadores, corregimientos y comunidades ribereñas (4 municipios)
            </p>
          </div>
        </div>

        {/* Tarjetas por municipio cercano */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {MUNICIPIOS_MANGLAR_2025.map((m) => (
            <div
              key={m.municipio}
              className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[var(--cienaga)]">
                  <Building2 className="w-4 h-4 shrink-0" strokeWidth={2} />
                  <span className="text-[11px] font-bold uppercase tracking-wider">
                    {m.subregion}
                  </span>
                </div>
                <h3 className="font-bold text-base text-[var(--tinta)] mt-1">{m.municipio}</h3>
                <p className="text-xs text-[var(--tinta-suave)] mt-1">{m.zonaManglar}</p>
              </div>
              <div className="pt-2.5 border-t border-[var(--borde)] space-y-1">
                <div className="font-mono font-bold text-lg text-[var(--acento)]">
                  {m.habitantes.toLocaleString('es-CO')}
                </div>
                <div className="text-[11px] text-[var(--tinta-suave)] font-mono">
                  {m.mujeres.toLocaleString('es-CO')} M · {m.hombres.toLocaleString('es-CO')} H
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Métricas en vivo + Mapa de calor */}
      <LandingMetricasYMapa />

      {/* Datos Abiertos publicos */}
      <DatosAbiertosPublicos />
    </div>
  );
}
