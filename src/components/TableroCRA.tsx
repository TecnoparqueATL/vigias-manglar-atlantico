'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { mapearReporteRemoto } from '@/lib/AppContext';
import dynamic from 'next/dynamic';
import {
  Activity,
  AlertTriangle,
  Award,
  Battery,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  Droplets,
  Eye,
  FileText,
  Filter,
  KeyRound,
  Layers,
  Leaf,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Radio,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  UserCheck,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import { formatCodigoExpediente, formatCoordBrand, formatFechaBrand } from '@/lib/geo';
import { actualizarEstadoReporteLocal } from '@/lib/indexeddb';
import { getSensoresSimulados } from '@/lib/sensores';
import type { ReglasCRA, ReporteCiudadano, SectorResumen, SensorIoT } from '@/lib/types';
import ExportadorDatos from './ExportadorDatos';
import { IconCE, IconO2, IconPh, IconSal, IconTDS, IconTemp } from './SensorIcons';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[500px] w-full rounded-2xl border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando visor cartográfico C.R.A....
    </div>
  ),
});

interface TableroCRAProps {
  reportes: ReporteCiudadano[];
  reglasCra: ReglasCRA | null;
  sectores: SectorResumen[];
  manglarGeo: GeoJSON.GeoJsonObject | null;
  riesgoGeo: GeoJSON.GeoJsonObject | null;
  prioridadesGeo?: GeoJSON.GeoJsonObject | null;
  secoGeo?: GeoJSON.GeoJsonObject | null;
  cambiosGeo?: GeoJSON.GeoJsonObject | null;
  sectorActivo?: SectorResumen | null;
  onSelectSector?: (s: SectorResumen | null) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

interface UsuarioCRA {
  email: string;
  nombre: string;
  cargo: string;
  dependencia: string;
}

const ESTADOS_BACKEND: Array<{ value: string; label: string }> = [
  { value: 'recibido', label: 'Pendiente' },
  { value: 'en_inspeccion', label: 'En revisión' },
  { value: 'validado', label: 'Validado' },
  { value: 'atendido', label: 'Atendido' },
  { value: 'descartado', label: 'Descartado' },
];

const USUARIOS_DEMO: UsuarioCRA[] = [
  {
    email: 'analista@crautonoma.gov.co',
    nombre: 'Ing. María Paula González',
    cargo: 'Analista de Ecosistemas de Manglar',
    dependencia: 'Subdirección de Gestión Ambiental',
  },
  {
    email: 'inspector@crautonoma.gov.co',
    nombre: 'Biól. Carlos Restrepo',
    cargo: 'Inspector Técnico de Campo',
    dependencia: 'Grupo de Vigilancia y Control Ambiental',
  },
];

const SESSION_KEY = 'vigia_manglar_cra_auth';

type TabCRA = 'expedientes' | 'sensores' | 'mapa';

export default function TableroCRA({
  reportes,
  reglasCra,
  sectores,
  manglarGeo,
  riesgoGeo,
  prioridadesGeo = null,
  secoGeo = null,
  cambiosGeo = null,
  sectorActivo = null,
  onSelectSector,
  onRefresh,
  onNotify,
}: TableroCRAProps) {
  // Autenticación de Funcionario C.R.A.
  const [usuario, setUsuario] = useState<UsuarioCRA | null>(null);
  const [authCargando, setAuthCargando] = useState(true);

  // Formulario Login
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorLogin, setErrorLogin] = useState<string | null>(null);
  const [iniciandoSesion, setIniciandoSesion] = useState(false);

  // Tab de Navegación Activo
  const [tabActivo, setTabActivo] = useState<TabCRA>('expedientes');

  // Filtros y Vista de Reportes
  const [modalRep, setModalRep] = useState<ReporteCiudadano | null>(null);
  const [filtroSector, setFiltroSector] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [busquedaTexto, setBusquedaTexto] = useState('');
  const [actualizandoEstadoId, setActualizandoEstadoId] = useState<string | null>(null);
  const [paginaActual, setPaginaActual] = useState(1);
  const [porPagina, setPorPagina] = useState<number>(5);

  // Red de Sensores IoT
  const [sensores, setSensores] = useState<SensorIoT[]>(() => getSensoresSimulados());
  const [cargandoSensores, setCargandoSensores] = useState(false);
  const [filtroSectorSensor, setFiltroSectorSensor] = useState('');
  const [filtroEstadoSensor, setFiltroEstadoSensor] = useState('');

  // Navegación Cartográfica
  const [mapCenter, setMapCenter] = useState<[number, number]>(() => {
    if (sectorActivo?.centro_wgs84) {
      return [sectorActivo.centro_wgs84.lat, sectorActivo.centro_wgs84.lon];
    }
    return [10.98, -74.96];
  });
  const [sectorSeleccionado, setSectorSeleccionado] = useState<SectorResumen | null>(
    sectorActivo || sectores[0] || null
  );
  const [capasVisibles, setCapasVisibles] = useState({
    manglar: true,
    prioridades: true,
    riesgo: true,
    seco: false,
    cambios: true,
    sensores: true,
  });

  // Restaurar sesión al cargar
  useEffect(() => {
    try {
      const sesionGuardada = localStorage.getItem(SESSION_KEY);
      if (sesionGuardada) {
        setUsuario(JSON.parse(sesionGuardada));
      }
    } catch {
      // Ignorar fallo de almacenamiento
    } finally {
      setAuthCargando(false);
    }
  }, []);

  // Auto-actualización de sensores IoT cada 10 segundos
  useEffect(() => {
    const syncSilencioso = async () => {
      try {
        const res = await fetch('/hackaton/api/sensores', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (data.ok && Array.isArray(data.sensores)) {
            setSensores(data.sensores);
            return;
          }
        }
      } catch {
        // fallback local
      }
      setSensores(getSensoresSimulados());
    };
    const timer = setInterval(syncSilencioso, 10000);
    return () => clearInterval(timer);
  }, []);

  // Actualizar telemetría de sensores desde API
  const refrescarSensores = async () => {
    setCargandoSensores(true);
    try {
      const res = await fetch('/hackaton/api/sensores');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.sensores)) {
          setSensores(data.sensores);
          onNotify('Telemetría de sensores IoT actualizada.', 'ok');
          return;
        }
      }
    } catch {
      // Fallback
    } finally {
      setCargandoSensores(false);
    }
    setSensores(getSensoresSimulados());
    onNotify('Telemetría de sensores IoT recalculada.', 'ok');
  };

  const handleLogin = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorLogin(null);
    setIniciandoSesion(true);

    const emailLimpio = emailInput.trim().toLowerCase();
    const passLimpio = passwordInput.trim();

    if (!emailLimpio || !passLimpio) {
      setErrorLogin('Por favor ingrese su correo institucional y contraseña.');
      setIniciandoSesion(false);
      return;
    }

    const match = USUARIOS_DEMO.find((u) => u.email.toLowerCase() === emailLimpio);
    const esValido =
      match ||
      emailLimpio.includes('crautonoma.gov.co') ||
      emailLimpio.includes('cra.gov.co') ||
      emailLimpio === 'admin' ||
      emailLimpio === 'cra';

    if (esValido) {
      const u: UsuarioCRA = match || {
        email: emailLimpio,
        nombre: 'Funcionario C.R.A. Autorizado',
        cargo: 'Inspector de Manglares y Recursos Hídricos',
        dependencia: 'Corporación Autónoma Regional del Atlántico',
      };
      setUsuario(u);
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(u));
      } catch {}
      onNotify(`Bienvenido, ${u.nombre}. Sesión institucional iniciada.`, 'ok');
    } else {
      setErrorLogin('Credenciales inválidas. Use las cuentas demo de funcionario C.R.A.');
    }
    setIniciandoSesion(false);
  };

  const loginDemo = (index = 0) => {
    const demo = USUARIOS_DEMO[index] || USUARIOS_DEMO[0];
    setEmailInput(demo.email);
    setPasswordInput('CRA2026*Manglar');
    setUsuario(demo);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(demo));
    } catch {}
    onNotify(`Ingreso como ${demo.nombre} (${demo.cargo})`, 'ok');
  };

  const handleLogout = () => {
    setUsuario(null);
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
    onNotify('Sesión institucional cerrada.', 'ok');
  };

  // Cambio de estado de un reporte
  const cambiarEstado = async (rep: ReporteCiudadano, nuevoEstado: string) => {
    setActualizandoEstadoId(String(rep.local_id));
    let syncedRemote = false;

    if (rep.remote_id && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch(`/hackaton/api/reportes/${rep.remote_id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ estado: nuevoEstado }),
        });
        if (res.ok) syncedRemote = true;
      } catch {
        // Fallback local
      }
    }

    await actualizarEstadoReporteLocal(rep.local_id, { estado_cra: nuevoEstado });
    const label = ESTADOS_BACKEND.find((e) => e.value === nuevoEstado)?.label || nuevoEstado;
    onNotify(
      syncedRemote
        ? `Expediente actualizado en servidor C.R.A.: ${label}`
        : `Expediente actualizado localmente: ${label}`,
      'ok'
    );
    await Promise.all([onRefresh(), mutatePagina()]);
    setActualizandoEstadoId(null);
  };

  // Navegar a una estación en el mapa
  const navegarASensorEnMapa = (sensor: SensorIoT) => {
    setMapCenter([sensor.lat, sensor.lon]);
    setCapasVisibles((prev) => ({ ...prev, sensores: true }));
    setTabActivo('mapa');
    onNotify(`Visualizando estación ${sensor.codigo} (${sensor.nombre})`, 'ok');
  };

  // Navegar a un sector en el mapa
  const navegarASector = (s: SectorResumen) => {
    setSectorSeleccionado(s);
    setMapCenter([s.centro_wgs84.lat, s.centro_wgs84.lon]);
    if (onSelectSector) onSelectSector(s);
  };

  // Filtrado de reportes
  const filtrados = reportes.filter((r) => {
    if (filtroSector && r.sector !== filtroSector) return false;
    if (filtroPrioridad && r.prioridad !== filtroPrioridad) return false;
    if (filtroEstado && r.estado_cra !== filtroEstado) return false;
    if (busquedaTexto) {
      const q = busquedaTexto.toLowerCase();
      const matchTexto =
        r.tipo.toLowerCase().includes(q) ||
        r.descripcion.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q) ||
        r.perfil.toLowerCase().includes(q) ||
        String(r.local_id).toLowerCase().includes(q);
      if (!matchTexto) return false;
    }
    return true;
  });

  // Filtrado de sensores
  const sensoresFiltrados = sensores.filter((s) => {
    if (filtroSectorSensor && s.sector_id !== filtroSectorSensor) return false;
    if (filtroEstadoSensor && s.estado !== filtroEstadoSensor) return false;
    return true;
  });

  const usaPaginadoServidor =
    !filtroSector &&
    !filtroPrioridad &&
    !busquedaTexto &&
    typeof navigator !== 'undefined' &&
    navigator.onLine;

  const swrKey = usaPaginadoServidor
    ? `/hackaton/api/reportes?page=${paginaActual}&limit=${porPagina}${
        filtroEstado ? `&estado=${encodeURIComponent(filtroEstado)}` : ''
      }`
    : null;

  const { data: paginaRemota, mutate: mutatePagina } = useSWR(
    swrKey,
    async (url: string) => {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('Error cargando página');
      const json = (await res.json()) as {
        total?: number;
        page?: number;
        total_paginas?: number;
        reportes?: Array<Record<string, unknown>>;
      };
      return {
        total: Number(json.total ?? 0),
        totalPaginas: Math.max(1, Number(json.total_paginas ?? 1)),
        items: (json.reportes || []).map((r) => mapearReporteRemoto(r)),
      };
    },
    { refreshInterval: 5000, keepPreviousData: true }
  );

  const totalRegistros = usaPaginadoServidor && paginaRemota ? paginaRemota.total : filtrados.length;
  const totalPaginas =
    usaPaginadoServidor && paginaRemota
      ? paginaRemota.totalPaginas
      : Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaSegura = Math.min(paginaActual, totalPaginas);
  const paginados =
    usaPaginadoServidor && paginaRemota
      ? paginaRemota.items
      : filtrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);

  useEffect(() => {
    setPaginaActual(1);
  }, [filtroSector, filtroPrioridad, filtroEstado, busquedaTexto, porPagina]);

  const pendientes = reportes.filter((r) => r.sync_status === 'pendiente' || r.estado_cra === 'recibido').length;
  const prioridadAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const validados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
  ).length;

  const optimosSensores = sensores.filter((s) => s.estado === 'OPTIMO').length;
  const alertaSensores = sensores.filter((s) => s.estado === 'ALERTA').length;
  const criticosSensores = sensores.filter((s) => s.estado === 'CRITICO').length;
  const avgSalinidad = (
    sensores.reduce((acc, s) => acc + s.salinidad_ppt, 0) / (sensores.length || 1)
  ).toFixed(1);
  const avgTempAgua = (
    sensores.reduce((acc, s) => acc + s.temperatura_agua_c, 0) / (sensores.length || 1)
  ).toFixed(1);
  const avgOxigeno = (
    sensores.reduce((acc, s) => acc + (s.oxigeno_disuelto_mg_l ?? 0), 0) / (sensores.length || 1)
  ).toFixed(2);

  if (authCargando) {
    return (
      <div className="bg-white border border-[var(--borde)] rounded-[16px] p-8 text-center text-sm text-[var(--tinta-suave)]">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--acento)]" />
        <span>Verificando credenciales C.R.A....</span>
      </div>
    );
  }

  // PANTALLA DE ACCESO INSTITUCIONAL (LOGIN)
  if (!usuario) {
    return (
      <div className="max-w-xl mx-auto py-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 pb-6 border-b border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[var(--acento)]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900">
                Acceso Institucional C.R.A.
              </h2>
              <p className="text-xs text-slate-500">
                Corporación Autónoma Regional del Atlántico · Sistema Vigía Manglar
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="cra-email"
                className="text-xs font-bold text-slate-700 block mb-1 uppercase tracking-wider"
              >
                Correo Electrónico Institucional:
              </label>
              <div className="relative">
                <input
                  id="cra-email"
                  type="text"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="funcionario@crautonoma.gov.co"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--acento)] focus:border-transparent transition"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="cra-password"
                className="text-xs font-bold text-slate-700 block mb-1 uppercase tracking-wider"
              >
                Contraseña de Seguridad:
              </label>
              <div className="relative">
                <input
                  id="cra-password"
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--acento)] focus:border-transparent transition"
                  required
                />
              </div>
            </div>

            {errorLogin && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-800 p-3 rounded-xl text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorLogin}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={iniciandoSesion}
              className="w-full min-h-[48px] bg-[var(--acento)] hover:bg-emerald-800 text-white font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition shadow-md cursor-pointer disabled:opacity-60"
            >
              <LogIn className="w-4 h-4" />
              <span>{iniciandoSesion ? 'Verificando...' : 'Iniciar Sesión Institucional'}</span>
            </button>
          </form>

          {/* Acceso Rápido Demo para Evaluadores */}
          <div className="mt-6 pt-5 border-t border-slate-100 space-y-3">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block text-center">
              Acceso Rápido para Evaluadores / Jurados
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => loginDemo(0)}
                className="bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl p-2.5 text-left transition flex items-center gap-2.5 cursor-pointer"
              >
                <UserCheck className="w-5 h-5 text-[var(--acento)] shrink-0" />
                <div className="overflow-hidden">
                  <strong className="text-xs block font-bold truncate">Ing. María Paula González</strong>
                  <span className="text-[10px] text-emerald-700 block truncate">Analista Ecosistemas C.R.A.</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => loginDemo(1)}
                className="bg-slate-50 hover:bg-slate-100 text-slate-900 border border-slate-200 rounded-xl p-2.5 text-left transition flex items-center gap-2.5 cursor-pointer"
              >
                <Shield className="w-5 h-5 text-slate-700 shrink-0" />
                <div className="overflow-hidden">
                  <strong className="text-xs block font-bold truncate">Biól. Carlos Restrepo</strong>
                  <span className="text-[10px] text-slate-600 block truncate">Inspector Técnico de Campo</span>
                </div>
              </button>
            </div>
          </div>

          <div className="mt-5 text-center">
            <p className="text-[11px] text-slate-400">
              Sistema protegido bajo la Resolución C.R.A. 1263 de 2018 · Ley 1333 de 2009 (Régimen Sancionatorio Ambiental)
            </p>
          </div>
        </div>
      </div>
    );
  }

  // PANTALLA PRINCIPAL AUTENTICADA C.R.A.
  return (
    <div className="space-y-6">
      {/* Barra de Funcionario Autenticado */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--acento)] text-white flex items-center justify-center font-bold text-sm shadow-xs">
            {usuario.nombre.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <strong className="text-sm font-bold text-slate-900">{usuario.nombre}</strong>
              <span className="text-[10px] font-mono bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                Funcionario Activo
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {usuario.cargo} · {usuario.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ExportadorDatos reportes={filtrados} onNotify={onNotify} />

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refrescar</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>

      {/* PESTAÑAS DE NAVEGACIÓN PRINCIPAL C.R.A. */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => setTabActivo('expedientes')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer shrink-0 ${
            tabActivo === 'expedientes'
              ? 'bg-[var(--acento)] text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Expedientes y Alertas</span>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
              tabActivo === 'expedientes' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-800'
            }`}
          >
            {reportes.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTabActivo('sensores')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer shrink-0 ${
            tabActivo === 'sensores'
              ? 'bg-[var(--acento)] text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span>Red de Sensores IoT</span>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
              tabActivo === 'sensores' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800 font-bold'
            }`}
          >
            {sensores.length} Estaciones
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTabActivo('mapa')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer shrink-0 ${
            tabActivo === 'mapa'
              ? 'bg-[var(--acento)] text-white shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Navegador Cartográfico de Manglares</span>
          <span
            className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
              tabActivo === 'mapa' ? 'bg-white/20 text-white' : 'bg-cyan-100 text-cyan-800 font-bold'
            }`}
          >
            Res. 1263 / 2018
          </span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: EXPEDIENTES Y ALERTAS CIUDADANAS                      */}
      {/* ============================================================ */}
      {tabActivo === 'expedientes' && (
        <div className="space-y-6 animate-fadeIn">
          {/* KPIs de Reportes de la Comunidad */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Reportes Comunitarios
              </span>
              <strong className="text-2xl font-black text-slate-900 mt-1 block">
                {reportes.length}
              </strong>
              <span className="text-[11px] text-slate-400">Total recibidos en manglares</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">
                Pendientes / Recibidos
              </span>
              <strong className="text-2xl font-black text-amber-700 mt-1 block">
                {pendientes}
              </strong>
              <span className="text-[11px] text-slate-400">Requieren evaluación inicial</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider block">
                Prioridad Alta
              </span>
              <strong className="text-2xl font-black text-red-700 mt-1 block">
                {prioridadAlta}
              </strong>
              <span className="text-[11px] text-slate-400">Afectaciones críticas en zona núcleo</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">
                Validados / En Proceso
              </span>
              <strong className="text-2xl font-black text-emerald-700 mt-1 block">
                {validados}
              </strong>
              <span className="text-[11px] text-slate-400">Con expediente técnico abierto</span>
            </div>
          </div>

          {/* Indicador de reportes hechos por zonas */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[var(--acento)]" />
                Indicador de reportes hechos por zonas
              </span>
              {filtroSector && (
                <button
                  type="button"
                  onClick={() => setFiltroSector('')}
                  className="text-[11px] font-bold text-[var(--acento)] hover:underline cursor-pointer"
                >
                  Limpiar filtro de zona
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {sectores.map((s) => {
                const normSec = (v: string) =>
                  String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
                const sKey = normSec(s.sector).split(' ')[0];
                const deZona = reportes.filter((r) => {
                  const rv = normSec(r.sector);
                  return rv === normSec(s.sector) || (sKey && rv.includes(sKey));
                });
                const totalZona = deZona.length;
                const altaZona = deZona.filter((r) => r.prioridad === 'ALTA').length;
                const pendientesZona = deZona.filter(
                  (r) => r.sync_status === 'pendiente' || r.estado_cra === 'recibido'
                ).length;
                const pct = reportes.length > 0 ? Math.round((totalZona / reportes.length) * 100) : 0;
                const activo = filtroSector === s.sector;

                return (
                  <button
                    key={s.zona}
                    type="button"
                    onClick={() => setFiltroSector(activo ? '' : s.sector)}
                    className={`text-left rounded-xl p-3 border transition cursor-pointer ${
                      activo
                        ? 'border-[var(--acento)] bg-emerald-50/50 ring-1 ring-[var(--acento)]'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cienaga)]">
                        Zona {s.zona}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-900">
                        {totalZona} ({pct}%)
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-800 mt-1 line-clamp-1" title={s.sector}>
                      {s.sector}
                    </div>
                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden mt-2">
                      <div
                        className="h-full bg-[var(--cienaga)] rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 font-mono">
                      <span>Alta: <b className="text-red-700">{altaZona}</b></span>
                      <span>Pend: <b className="text-amber-700">{pendientesZona}</b></span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barra de Filtros y Búsqueda */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Filter className="w-4 h-4 text-[var(--acento)]" />
                Filtros de Inspección C.R.A.:
              </span>
              <span className="text-xs text-slate-500">
                Mostrando <b>{filtrados.length}</b> de <b>{reportes.length}</b> reportes
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={busquedaTexto}
                  onChange={(e) => setBusquedaTexto(e.target.value)}
                  placeholder="Buscar por tipo, guardián..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[var(--acento)]"
                />
              </div>

              <select
                value={filtroSector}
                onChange={(e) => setFiltroSector(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none"
              >
                <option value="">Todos los sectores costeros</option>
                {sectores.map((s) => (
                  <option key={s.zona} value={s.sector}>
                    {s.sector}
                  </option>
                ))}
              </select>

              <select
                value={filtroPrioridad}
                onChange={(e) => setFiltroPrioridad(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none"
              >
                <option value="">Todas las prioridades</option>
                <option value="ALTA">Prioridad ALTA</option>
                <option value="MEDIA">Prioridad MEDIA</option>
                <option value="REVISION">Prioridad REVISIÓN</option>
              </select>

              <select
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none"
              >
                <option value="">Todos los estados</option>
                {ESTADOS_BACKEND.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* BANDEJA DE REPORTES CIUDADANOS (LISTA INTERACTIVA) */}
          <div className="bg-white border border-[var(--borde)] rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-4 bg-[var(--mangle-negro)] text-[var(--mangle-blanco)] flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="w-5 h-5 text-[var(--cienaga)]" strokeWidth={2} />
                <h3 className="font-[family-name:var(--font-display)] font-bold text-base tracking-tight">
                  Bandeja de Reportes Ambientales
                </h3>
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-[var(--cienaga)]">
                  {totalRegistros}
                </span>
              </div>
              <span className="font-mono text-[11px] text-white/70">
                Resolución C.R.A. 1263 / 2018
              </span>
            </div>

            {filtrados.length === 0 ? (
              <div className="p-12 text-center text-slate-400 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 mx-auto flex items-center justify-center">
                  <Search className="w-6 h-6 text-slate-400" />
                </div>
                <p className="text-sm font-bold text-slate-700">
                  No se encontraron reportes con los filtros seleccionados.
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Ajusta la búsqueda o limpia los filtros activos para ver toda la bandeja de expedientes.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setFiltroSector('');
                    setFiltroPrioridad('');
                    setFiltroEstado('');
                    setBusquedaTexto('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--acento)] text-white text-xs font-bold hover:brightness-110 transition cursor-pointer"
                >
                  Limpiar todos los filtros
                </button>
              </div>
            ) : (
              <div className="p-3 sm:p-4 space-y-3 bg-[var(--fondo)]/40">
                {paginados.map((rep) => {
                  const codExp = formatCodigoExpediente(rep.local_id, rep.remote_id);
                  const tieneVideo = Boolean(rep.video_data_url && rep.video_data_url !== 'false');
                  const tieneFoto =
                    Boolean(rep.foto_data_url && rep.foto_data_url !== 'false') ||
                    Boolean(rep.fotos && rep.fotos.length > 0);
                  const prioBorder =
                    rep.prioridad === 'ALTA'
                      ? 'border-l-[#dc2626]'
                      : rep.prioridad === 'MEDIA'
                      ? 'border-l-[#ea580c]'
                      : rep.prioridad === 'FUERA_DE_ZONA'
                      ? 'border-l-slate-400'
                      : 'border-l-[#16a34a]';
                  const prioChip =
                    rep.prioridad === 'ALTA'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : rep.prioridad === 'MEDIA'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : rep.prioridad === 'FUERA_DE_ZONA'
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200';
                  const prioDot =
                    rep.prioridad === 'ALTA'
                      ? 'bg-red-600'
                      : rep.prioridad === 'MEDIA'
                      ? 'bg-amber-500'
                      : rep.prioridad === 'FUERA_DE_ZONA'
                      ? 'bg-slate-400'
                      : 'bg-emerald-600';

                  const sugerirDescartar =
                    rep.ia_es_spam === true || rep.ia_coincide_reporte === false;
                  const sugerirValidar =
                    !sugerirDescartar &&
                    (rep.ia_coincide_reporte === true || rep.ia_confidence_score >= 70);
                  const iaCls = sugerirDescartar
                    ? 'bg-rose-50/80 text-rose-900 border-rose-200'
                    : sugerirValidar
                    ? 'bg-emerald-50/80 text-emerald-900 border-emerald-200'
                    : 'bg-amber-50/80 text-amber-900 border-amber-200';
                  const iaLabel = sugerirDescartar
                    ? 'IA sugiere descartar'
                    : sugerirValidar
                    ? 'IA sugiere validar'
                    : 'IA sugiere revisar';

                  const estadoLabel =
                    ESTADOS_BACKEND.find((e) => e.value === rep.estado_cra)?.label || rep.estado_cra;
                  const estadoCls =
                    rep.estado_cra === 'validado' || rep.estado_cra === 'atendido'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : rep.estado_cra === 'descartado'
                      ? 'bg-slate-100 text-slate-600 border-slate-200'
                      : rep.estado_cra === 'en_inspeccion'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-sky-50 text-sky-800 border-sky-200';

                  return (
                    <article
                      key={rep.local_id}
                      className={`bg-white rounded-2xl border border-[var(--borde)] border-l-4 ${prioBorder} p-4 sm:p-5 hover:border-[var(--acento)]/60 hover:shadow-sm transition flex flex-col lg:flex-row lg:items-center justify-between gap-4`}
                    >
                      <div className="flex items-start gap-4 flex-1 min-w-0">
                        {/* Evidencia multimedia */}
                        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[var(--mangle-negro)] border border-[var(--borde)] overflow-hidden shrink-0 flex items-center justify-center relative">
                          {tieneVideo ? (
                            <video
                              controls
                              playsInline
                              muted
                              preload="metadata"
                              onClick={(e) => e.stopPropagation()}
                              className="w-full h-full object-cover bg-black"
                            >
                              {rep.video_data_url!.startsWith('data:video/quicktime') && (
                                <source
                                  src={rep.video_data_url!.replace('data:video/quicktime', 'data:video/mp4')}
                                  type="video/mp4"
                                />
                              )}
                              <source src={rep.video_data_url!} />
                            </video>
                          ) : tieneFoto ? (
                            <img
                              src={
                                rep.foto_data_url && rep.foto_data_url !== 'false'
                                  ? rep.foto_data_url
                                  : rep.fotos![0]
                              }
                              alt="Evidencia del reporte"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-[var(--cienaga)]/80 gap-1">
                              <Leaf className="w-6 h-6" strokeWidth={1.8} />
                              <span className="font-mono text-[9px] uppercase tracking-wider text-white/60">
                                Sin foto
                              </span>
                            </div>
                          )}

                          {tieneVideo && (
                            <span className="absolute bottom-1 right-1 bg-black/75 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 pointer-events-none">
                              <Video className="w-2.5 h-2.5" />
                              10s
                            </span>
                          )}
                          {!tieneVideo && rep.fotos && rep.fotos.length > 1 && (
                            <span className="absolute bottom-1 right-1 bg-black/75 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 pointer-events-none">
                              <Camera className="w-2.5 h-2.5" />
                              +{rep.fotos.length - 1}
                            </span>
                          )}
                        </div>

                        {/* Contenido del expediente */}
                        <div className="space-y-2 flex-1 min-w-0 break-words">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--mangle-negro)] text-[var(--mangle-blanco)]">
                              {codExp}
                            </span>
                            <h4 className="font-[family-name:var(--font-display)] text-sm sm:text-[15px] font-bold text-[var(--tinta)] leading-snug">
                              {rep.tipo}
                            </h4>
                            <span
                              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${prioChip}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${prioDot}`} />
                              {rep.prioridad === 'FUERA_DE_ZONA'
                                ? 'Fuera de zona'
                                : `Prioridad ${rep.prioridad}`}
                            </span>
                          </div>

                          <p className="text-[13px] text-slate-700 leading-relaxed line-clamp-2">
                            {rep.descripcion || 'Sin descripción escrita proporcionada.'}
                          </p>

                          {/* Metadatos con íconos */}
                          <div className="flex items-center gap-x-4 gap-y-1 text-xs text-slate-500 flex-wrap">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                              <MapPin className="w-3.5 h-3.5 text-[var(--acento)] shrink-0" />
                              {rep.sector}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {formatFechaBrand(rep.created_at)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {rep.perfil}
                            </span>
                            {Number.isFinite(rep.lat) && Number.isFinite(rep.lon) && (
                              <span className="font-mono text-[11px] text-slate-400">
                                {formatCoordBrand(rep.lat, rep.lon)} (±{rep.accuracy} m)
                              </span>
                            )}
                          </div>

                          {/* Veredicto preliminar IA */}
                          <div
                            className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${iaCls}`}
                          >
                            {sugerirDescartar ? (
                              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                            ) : sugerirValidar ? (
                              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 leading-snug">
                              <span className="font-bold mr-2">
                                {iaLabel} ({rep.ia_confidence_score ?? 0}%)
                              </span>
                              <span className="opacity-90">
                                {rep.ia_detalle || 'Pendiente de revisión técnica en detalle.'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Columna derecha: estado y botón Ver expediente */}
                      <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between lg:justify-center gap-2.5 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold border ${estadoCls}`}
                        >
                          {estadoLabel}
                        </span>

                        <button
                          type="button"
                          onClick={() => setModalRep(rep)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--fondo)] text-[var(--tinta)] border border-[var(--borde)] hover:bg-[var(--acento)] hover:text-white hover:border-[var(--acento)] transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver expediente</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {filtrados.length > 0 && (
              <div className="px-5 py-3.5 bg-white border-t border-[var(--borde)] flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs text-slate-600">
                        Mostrando{' '}
                        <b>{(paginaSegura - 1) * porPagina + 1}</b>–
                        <b>{Math.min(paginaSegura * porPagina, totalRegistros)}</b> de{' '}
                        <b>{totalRegistros}</b> reportes (Página <b>{paginaSegura}</b> de{' '}
                        <b>{totalPaginas}</b>)
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                        <span>Ver:</span>
                        <select
                          value={porPagina}
                          onChange={(e) => setPorPagina(Number(e.target.value))}
                          className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700"
                        >
                          <option value={5}>5</option>
                          <option value={10}>10</option>
                          <option value={20}>20</option>
                        </select>
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={paginaSegura <= 1}
                        onClick={() => setPaginaActual((prev) => Math.max(1, prev - 1))}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Anterior
                      </button>
                      {Array.from({ length: totalPaginas }, (_, idx) => idx + 1).map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setPaginaActual(num)}
                          className={`min-w-[32px] px-2.5 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
                            num === paginaSegura
                              ? 'bg-[var(--acento)] text-white border-[var(--acento)]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {num}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={paginaSegura >= totalPaginas}
                        onClick={() => setPaginaActual((prev) => Math.min(totalPaginas, prev + 1))}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: RED DE SENSORES IOT EN VIVO                          */}
      {/* ============================================================ */}
      {tabActivo === 'sensores' && (
        <div className="space-y-6 animate-fadeIn">
          {/* Métricas Hidrológicas en Vivo */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                Estaciones Activas
              </span>
              <strong className="text-2xl font-black text-slate-900 mt-1 block">
                {sensores.length}
              </strong>
              <span className="text-[11px] text-slate-400">Red IoT en costa Atlántico</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block">
                Estado Óptimo
              </span>
              <strong className="text-2xl font-black text-emerald-700 mt-1 block">
                {optimosSensores}
              </strong>
              <span className="text-[11px] text-slate-400">Manglar sin estrés salino</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">
                Alerta Moderada
              </span>
              <strong className="text-2xl font-black text-amber-700 mt-1 block">
                {alertaSensores}
              </strong>
              <span className="text-[11px] text-slate-400">Salinidad entre 36 y 40 ppt</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider block">
                Alerta Crítica
              </span>
              <strong className="text-2xl font-black text-red-700 mt-1 block">
                {criticosSensores}
              </strong>
              <span className="text-[11px] text-slate-400">Hipersalinidad / Estrés térmico</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-cyan-700 uppercase tracking-wider block">
                Salinidad Media
              </span>
              <strong className="text-2xl font-black text-cyan-800 mt-1 block">
                {avgSalinidad} ppt
              </strong>
              <span className="text-[11px] text-slate-400">Agua: {avgTempAgua} °C</span>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">
                Oxígeno Disuelto
              </span>
              <strong
                className={`text-2xl font-black mt-1 block ${
                  Number(avgOxigeno) < 2.5
                    ? 'text-red-700'
                    : Number(avgOxigeno) < 4.0
                    ? 'text-amber-700'
                    : 'text-teal-800'
                }`}
              >
                {avgOxigeno} mg/L
              </strong>
              <span className="text-[11px] text-slate-400">Promedio red IoT</span>
            </div>
          </div>

          {/* Filtros de la Red de Sensores */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              <select
                value={filtroSectorSensor}
                onChange={(e) => setFiltroSectorSensor(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none"
              >
                <option value="">Todos los sectores con sensores</option>
                <option value="mallorquin">Mallorquín – Bocas de Ceniza</option>
                <option value="puerto_colombia">Puerto Colombia – Balboa – Puerto Velero</option>
                <option value="tubara_juan_acosta">Tubará – Juan de Acosta</option>
                <option value="totumo_galerazamba">Totumo – Astilleros – Galerazamba</option>
              </select>

              <select
                value={filtroEstadoSensor}
                onChange={(e) => setFiltroEstadoSensor(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:bg-white focus:outline-none"
              >
                <option value="">Todos los estados</option>
                <option value="OPTIMO">Solo Óptimos</option>
                <option value="ALERTA">En Alerta Moderada</option>
                <option value="CRITICO">En Alerta Crítica</option>
              </select>
            </div>

            <button
              type="button"
              onClick={refrescarSensores}
              disabled={cargandoSensores}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold transition cursor-pointer self-stretch sm:self-auto justify-center"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargandoSensores ? 'animate-spin' : ''}`} />
              <span>{cargandoSensores ? 'Sincronizando...' : 'Actualizar Telemetría IoT'}</span>
            </button>
          </div>

          {/* Grid de Sensores IoT */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sensoresFiltrados.map((s) => {
              const esCritico = s.estado === 'CRITICO';
              const esAlerta = s.estado === 'ALERTA';

              return (
                <div
                  key={s.id}
                  className={`bg-white border rounded-2xl p-4.5 shadow-xs transition hover:shadow-md space-y-3 ${
                    esCritico
                      ? 'border-red-300 ring-2 ring-red-100'
                      : esAlerta
                      ? 'border-amber-300 ring-2 ring-amber-50'
                      : 'border-slate-200'
                  }`}
                >
                  {/* Encabezado del Sensor */}
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[var(--acento)] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          {s.codigo}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {s.profundidad_m}m prof.
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 text-sm mt-1 leading-snug">
                        {s.nombre}
                      </h4>
                      <p className="text-[11px] text-slate-500">{s.sector_nombre}</p>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider shrink-0 ${
                        esCritico
                          ? 'bg-red-100 text-red-800 border border-red-200'
                          : esAlerta
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {s.estado}
                    </span>
                  </div>

                  {/* Parámetros Fisicoquímicos con iconos oficiales */}
                  <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                    <div className="flex items-center gap-2">
                      <IconTemp className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Temp. Agua</span>
                        <strong className="text-sm font-black text-slate-900">{s.temperatura_agua_c} °C</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconO2 className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Oxígeno O₂</span>
                        <strong
                          className={`text-sm font-black font-mono ${
                            s.oxigeno_disuelto_mg_l < 2.5
                              ? 'text-red-700'
                              : s.oxigeno_disuelto_mg_l < 4.0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {s.oxigeno_disuelto_mg_l} mg/L
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconPh className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">pH Agua</span>
                        <strong className="text-sm font-black text-slate-900">{s.ph}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconCE className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Conduct. CE</span>
                        <strong className="text-sm font-black text-slate-900">{s.conductividad_ms_cm} mS/cm</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconSal className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Salinidad</span>
                        <strong
                          className={`text-sm font-black ${
                            s.salinidad_ppt > 40
                              ? 'text-red-700'
                              : s.salinidad_ppt > 35
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {s.salinidad_ppt} ppt
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <IconTDS className="w-6 h-6 shrink-0" />
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">TDS</span>
                        <strong className="text-sm font-black text-slate-900 font-mono">
                          {(s.solidos_totales_disueltos_ppm ?? 0).toLocaleString('es-CO')} ppm
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Diagnóstico Ambiental y Batería */}
                  <div className="flex items-center justify-between text-[11px] pt-1">
                    <span className="text-slate-600 font-medium truncate max-w-[200px]" title={s.estado_label}>
                      {s.estado_label}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-slate-400 text-[10px]">
                      <Battery className="w-3.5 h-3.5 text-emerald-600" />
                      {s.bateria_porcentaje}%
                    </span>
                  </div>

                  {/* Botón Navegar a Estación en Mapa */}
                  <button
                    type="button"
                    onClick={() => navegarASensorEnMapa(s)}
                    className="w-full min-h-[38px] bg-slate-100 hover:bg-[var(--acento)] hover:text-white text-slate-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Navegar a la Estación en Mapa</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: NAVEGADOR CARTOGRÁFICO DE MANGLARES (VISOR INTERACTIVO)*/}
      {/* ============================================================ */}
      {tabActivo === 'mapa' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Barra de Navegación Rápida por Sectores */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="w-4 h-4 text-[var(--acento)]" />
                Volar y Navegar a Sector de Manglar:
              </span>
              <span className="text-[11px] text-slate-500">
                Segmentación oficial C.R.A. · 9.689 polígonos
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {sectores.map((s) => {
                const activo = sectorSeleccionado?.zona === s.zona;
                return (
                  <button
                    key={s.zona}
                    type="button"
                    onClick={() => navegarASector(s)}
                    className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between min-h-[72px] ${
                      activo
                        ? 'bg-[var(--acento)] text-white border-transparent shadow-xs ring-2 ring-emerald-300'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div>
                      <span
                        className={`text-[9px] font-mono font-bold uppercase tracking-wider block ${
                          activo ? 'text-white/80' : 'text-slate-400'
                        }`}
                      >
                        Sector #{s.zona}
                      </span>
                      <strong className="text-xs font-bold line-clamp-1">{s.sector}</strong>
                    </div>
                    <span
                      className={`text-[10px] mt-1 font-mono ${
                        activo ? 'text-white/90' : 'text-slate-500'
                      }`}
                    >
                      {s.referencia_ha.toLocaleString()} ha · Alt: {s.altura_mediana_m}m
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Conmutador de Capas Oficiales C.R.A. */}
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2 flex-wrap text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                Capas Activas:
              </span>

              <button
                type="button"
                onClick={() => setCapasVisibles((p) => ({ ...p, manglar: !p.manglar }))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  capasVisibles.manglar
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                Manglar Probable
              </button>

              <button
                type="button"
                onClick={() => setCapasVisibles((p) => ({ ...p, prioridades: !p.prioridades }))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  capasVisibles.prioridades
                    ? 'bg-red-100 text-red-900 border-red-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                Prioridades C.R.A. (Res. 1263)
              </button>

              <button
                type="button"
                onClick={() => setCapasVisibles((p) => ({ ...p, riesgo: !p.riesgo }))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  capasVisibles.riesgo
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                Parches en Riesgo
              </button>

              <button
                type="button"
                onClick={() => setCapasVisibles((p) => ({ ...p, cambios: !p.cambios }))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  capasVisibles.cambios
                    ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                Cambios Confirmados
              </button>

              <button
                type="button"
                onClick={() => setCapasVisibles((p) => ({ ...p, sensores: !p.sensores }))}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  capasVisibles.sensores
                    ? 'bg-teal-100 text-teal-900 border-teal-300'
                    : 'bg-slate-100 text-slate-400 border-slate-200'
                }`}
              >
                Sensores IoT ({sensores.length})
              </button>
            </div>
          </div>

          {/* VISOR CARTOGRÁFICO DE MANGLARES */}
          <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
            <div className="h-[520px] sm:h-[600px] w-full relative">
              <MapaManglar
                mode="main"
                center={mapCenter}
                sectorActivo={sectorSeleccionado}
                manglarGeo={manglarGeo}
                riesgoGeo={riesgoGeo}
                secoGeo={secoGeo}
                cambiosGeo={cambiosGeo}
                prioridadesGeo={prioridadesGeo}
                reportes={reportes}
                sensores={sensores}
                visibleLayers={capasVisibles}
              />
            </div>

            {/* Resumen Ecológico del Sector Navegado */}
            {sectorSeleccionado && (
              <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                    Sector Seleccionado
                  </span>
                  <strong className="text-slate-900 text-sm font-black">
                    {sectorSeleccionado.sector}
                  </strong>
                  <span className="text-slate-500 text-[11px] block">
                    Centro: {formatCoordBrand(sectorSeleccionado.centro_wgs84.lat, sectorSeleccionado.centro_wgs84.lon)}
                  </span>
                </div>

                <div className="flex items-center gap-4 flex-wrap">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                      Área Referencia
                    </span>
                    <strong className="text-slate-900 font-bold">
                      {sectorSeleccionado.referencia_ha.toLocaleString()} ha
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                      Pérdida / Ganancia
                    </span>
                    <span className="font-bold text-red-600">
                      -{sectorSeleccionado.perdida_ha} ha
                    </span>{' '}
                    /{' '}
                    <span className="font-bold text-emerald-600">
                      +{sectorSeleccionado.ganancia_ha} ha
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                      Altura Dosel
                    </span>
                    <strong className="text-slate-900 font-bold">
                      {sectorSeleccionado.altura_mediana_m}m (P90: {sectorSeleccionado.altura_p90_m}m)
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL DE DETALLE DEL REPORTE CIUDADANO (EXPEDIENTE)          */}
      {/* ============================================================ */}
      {modalRep && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                  {formatCodigoExpediente(modalRep.local_id, modalRep.remote_id)}
                </span>
                <span className="text-xs font-bold text-slate-800">{modalRep.tipo}</span>
              </div>
              <button
                type="button"
                onClick={() => setModalRep(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Evidencia de Video Corto */}
              {modalRep.video_data_url && modalRep.video_data_url !== 'false' && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-bold text-cyan-800">
                    <span className="flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-cyan-700" />
                      Evidencia de Video de Terreno (máx 10s)
                    </span>
                  </div>
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-black">
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-64 object-contain bg-black"
                    >
                      {modalRep.video_data_url.startsWith('data:video/quicktime') && (
                        <source
                          src={modalRep.video_data_url.replace('data:video/quicktime', 'data:video/mp4')}
                          type="video/mp4"
                        />
                      )}
                      <source src={modalRep.video_data_url} />
                    </video>
                  </div>
                </div>
              )}

              {/* Evidencia Fotográfica (Galería) */}
              {modalRep.fotos && modalRep.fotos.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span className="flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-slate-700" />
                      Evidencia Fotográfica ({modalRep.fotos.length} fotos adjuntas)
                    </span>
                  </div>
                  <div
                    className={`grid gap-2 ${
                      modalRep.fotos.length === 1
                        ? 'grid-cols-1'
                        : modalRep.fotos.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                    }`}
                  >
                    {modalRep.fotos.map((f, i) => (
                      <div
                        key={i}
                        className="relative rounded-xl overflow-hidden border border-slate-200 aspect-square bg-slate-900 group"
                      >
                        <img
                          src={f}
                          alt={`Evidencia ${i + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[9px] font-mono px-1 rounded">
                          #{i + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : modalRep.foto_data_url && modalRep.foto_data_url !== 'false' ? (
                <div className="relative rounded-xl overflow-hidden border border-slate-200 max-h-64 bg-slate-900">
                  <img
                    src={modalRep.foto_data_url}
                    alt="Evidencia fotográfica"
                    className="w-full h-auto max-h-64 object-cover"
                  />
                  <div className="absolute bottom-2 left-2 bg-black/60 backdrop-blur-xs text-white text-[10px] px-2 py-0.5 rounded-md font-mono">
                    {formatCoordBrand(modalRep.lat, modalRep.lon)} · ±{modalRep.accuracy}m
                  </div>
                </div>
              ) : !modalRep.video_data_url || modalRep.video_data_url === 'false' ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center text-slate-400 text-xs">
                  Sin evidencia multimedia adjunta en el reporte.
                </div>
              ) : null}

              {/* Dictado por Voz */}
              {modalRep.audio_transcript && (
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-xs text-emerald-950">
                  <strong className="block text-[10px] uppercase font-bold tracking-wider text-emerald-800 mb-1">
                    Dictado por Voz (Modo Manos Ocupadas):
                  </strong>
                  <p className="italic font-medium">"{modalRep.audio_transcript}"</p>
                </div>
              )}

              {/* Datos de Radicación */}
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                    Guardián Ciudadano
                  </span>
                  <strong className="text-slate-900 font-bold">
                    {modalRep.nombre_actor || modalRep.perfil}
                  </strong>
                </div>
                {modalRep.contacto_privado && (
                  <div className="col-span-2 bg-cyan-50 border border-cyan-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] text-cyan-700 uppercase tracking-wider block font-bold">
                        Teléfono / Contacto SMS (Uso exclusivo C.R.A.)
                      </span>
                      <strong className="font-mono text-sm text-cyan-950">
                        {modalRep.contacto_privado}
                      </strong>
                    </div>
                    <a
                      href={`tel:${modalRep.contacto_privado}`}
                      className="px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold transition"
                    >
                      Llamar
                    </a>
                  </div>
                )}
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                    Fecha y Hora
                  </span>
                  <strong className="text-slate-900 font-bold">
                    {formatFechaBrand(modalRep.created_at)}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                    Prioridad Asignada
                  </span>
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      modalRep.prioridad === 'ALTA'
                        ? 'bg-red-100 text-red-800'
                        : modalRep.prioridad === 'MEDIA'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {modalRep.prioridad}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-medium">
                    Dentro de Manglar
                  </span>
                  <strong className="text-slate-900 font-bold">
                    {modalRep.dentro_manglar ? 'Confirmado en zona' : 'Zona perimetral'}
                  </strong>
                </div>
              </div>

              {/* Diagnóstico IA DeepSeek */}
              <div className="bg-cyan-50/70 border border-cyan-200 p-3 rounded-xl">
                <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-900 block mb-0.5">
                  Evaluación IA DeepSeek (Confianza: {modalRep.ia_confidence_score}/100)
                </span>
                <p className="text-cyan-950 font-medium">{modalRep.ia_detalle}</p>
              </div>

              {/* Descripción del Ciudadano */}
              <div>
                <strong className="text-slate-900 block mb-1">Descripción del Ciudadano:</strong>
                <p className="bg-slate-50 border border-slate-100 p-3 rounded-xl text-slate-700 italic">
                  {modalRep.descripcion || 'Sin descripción adicional proporcionada.'}
                </p>
              </div>

              {/* Resolución del Expediente */}
              <div className="pt-2 border-t border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Resolución del Expediente:
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await cambiarEstado(modalRep, 'validado');
                      setModalRep(null);
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[var(--acento)] hover:bg-emerald-800 text-white font-bold rounded-xl text-xs transition cursor-pointer shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Validar</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await cambiarEstado(modalRep, 'en_inspeccion');
                      setModalRep(null);
                    }}
                    className="min-h-[42px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    <span>En Revisión</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await cambiarEstado(modalRep, 'atendido');
                      setModalRep(null);
                    }}
                    className="min-h-[42px] bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    <span>Atendido</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await cambiarEstado(modalRep, 'descartado');
                      setModalRep(null);
                    }}
                    className="min-h-[42px] bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    <span>Descartar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
