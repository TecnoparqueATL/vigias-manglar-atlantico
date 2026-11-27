'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  Filter,
  KeyRound,
  Leaf,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { formatCodigoExpediente, formatCoordBrand, formatFechaBrand } from '@/lib/geo';
import { actualizarEstadoReporteLocal } from '@/lib/indexeddb';
import type { ReglasCRA, ReporteCiudadano, SectorResumen } from '@/lib/types';
import ExportadorDatos from './ExportadorDatos';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-[440px] w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando mapa de expedientes C.R.A....
    </div>
  ),
});

interface TableroCRAProps {
  reportes: ReporteCiudadano[];
  reglasCra: ReglasCRA | null;
  sectores: SectorResumen[];
  manglarGeo: GeoJSON.GeoJsonObject | null;
  riesgoGeo: GeoJSON.GeoJsonObject | null;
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

export default function TableroCRA({
  reportes,
  reglasCra,
  sectores,
  manglarGeo,
  riesgoGeo,
  onRefresh,
  onNotify,
}: TableroCRAProps) {
  // Estado de Autenticación
  const [usuario, setUsuario] = useState<UsuarioCRA | null>(null);
  const [authCargando, setAuthCargando] = useState(true);

  // Formulario Login
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [errorLogin, setErrorLogin] = useState<string | null>(null);
  const [iniciandoSesion, setIniciandoSesion] = useState(false);

  // Filtros y Vista de Reportes
  const [modalRep, setModalRep] = useState<ReporteCiudadano | null>(null);
  const [filtroSector, setFiltroSector] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [busquedaTexto, setBusquedaTexto] = useState('');
  const [actualizandoEstadoId, setActualizandoEstadoId] = useState<string | null>(null);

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

    // Acepta credenciales demo o cualquier correo institucional @crautonoma.gov.co / @cra.gov.co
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
    setEmailInput('');
    setPasswordInput('');
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {}
    onNotify('Sesión cerrada correctamente.');
  };

  const cambiarEstado = async (rep: ReporteCiudadano, nuevoEstado: string) => {
    const targetId = rep.remote_id ?? rep.local_id;
    setActualizandoEstadoId(String(rep.local_id));
    let syncedRemote = false;

    if (navigator.onLine && rep.remote_id !== undefined) {
      try {
        const res = await fetch(`/hackaton/api/reportes/${encodeURIComponent(String(targetId))}`, {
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
    await onRefresh();
    setActualizandoEstadoId(null);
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

  const pendientes = reportes.filter((r) => r.sync_status === 'pendiente' || r.estado_cra === 'recibido').length;
  const prioridadAlta = reportes.filter((r) => r.prioridad === 'ALTA').length;
  const validados = reportes.filter((r) =>
    ['validado', 'en_inspeccion', 'atendido'].includes(r.estado_cra)
  ).length;

  const checklists = reglasCra?.listas_chequeo_res_1263_2018 || {};

  if (authCargando) {
    return (
      <div className="bg-white border border-[var(--borde)] rounded-[16px] p-8 text-center text-sm text-[var(--tinta-suave)]">
        <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--acento)]" />
        <span>Verificando credenciales C.R.A....</span>
      </div>
    );
  }

  // PANTALLA 1: LOGIN INSTITUCIONAL C.R.A. (SI NO ESTÁ AUTENTICADO)
  if (!usuario) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm">
          {/* Logo y Encabezado */}
          <div className="text-center space-y-2 pb-6 border-b border-slate-100">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center mx-auto shadow-xs">
              <ShieldCheck className="w-9 h-9 text-[var(--acento)]" strokeWidth={2.2} />
            </div>
            <div className="pt-2">
              <span className="text-[11px] font-mono uppercase font-bold tracking-wider text-emerald-700 bg-emerald-100/60 px-3 py-1 rounded-full border border-emerald-200/60">
                Corporación Autónoma Regional del Atlántico
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-2">
                Panel Institucional C.R.A.
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto mt-1">
                Autenticación para inspectores y analistas ambientales. Acceso a denuncias comunitarias, auditoría y expedientes técnicos de manglar.
              </p>
            </div>
          </div>

          {/* Formulario de Login */}
          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="cra-email" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Correo Institucional
              </label>
              <div className="relative">
                <input
                  id="cra-email"
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="analista@crautonoma.gov.co"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--acento)] focus:border-transparent transition"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="cra-password" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                Contraseña de Funcionario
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

          {/* Acceso Rápido Demo para Jurados / Evaluadores */}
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

          {/* Nota Legal y Seguridad */}
          <div className="mt-5 text-center">
            <p className="text-[11px] text-slate-400">
              Sistema protegido bajo la Resolución C.R.A. 1263 de 2018 · Ley 1333 de 2009 (Régimen Sancionatorio Ambiental)
            </p>
          </div>
        </div>
      </div>
    );
  }

  // PANTALLA 2: BANDEJA DE REPORTES CIUDADANOS AUTENTICADA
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refrescar</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </div>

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
          {/* Búsqueda por texto */}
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

          {/* Filtro Sector */}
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

          {/* Filtro Prioridad */}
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

          {/* Filtro Estado */}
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
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[var(--acento)]" />
            <span>Bandeja de Reportes Ambientales Comunitarios</span>
          </h3>
          <span className="text-[11px] text-slate-500 font-medium">
            Resolución C.R.A. 1263 / 2018
          </span>
        </div>

        {filtrados.length === 0 ? (
          <div className="p-8 text-center text-slate-400 space-y-2">
            <Search className="w-8 h-8 mx-auto text-slate-300" />
            <p className="text-sm font-semibold">No se encontraron reportes con los filtros seleccionados.</p>
            <button
              type="button"
              onClick={() => {
                setFiltroSector('');
                setFiltroPrioridad('');
                setFiltroEstado('');
                setBusquedaTexto('');
              }}
              className="text-xs text-[var(--acento)] font-bold hover:underline"
            >
              Limpiar todos los filtros
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtrados.map((rep) => {
              const codExp = formatCodigoExpediente(rep.local_id, rep.remote_id);
              const isUpdating = actualizandoEstadoId === String(rep.local_id);

              return (
                <div
                  key={rep.local_id}
                  className="p-4 hover:bg-slate-50/80 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  {/* Info Principal del Reporte */}
                  <div className="flex items-start gap-3 flex-1">
                    {/* Miniatura Foto o Placeholder */}
                    <div className="w-14 h-14 rounded-xl bg-slate-900 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center relative">
                      {rep.video_data_url && rep.video_data_url !== 'false' ? (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-cyan-950 text-cyan-400">
                          <Video className="w-5 h-5" />
                          <span className="text-[8px] font-bold uppercase mt-0.5">Video</span>
                        </div>
                      ) : (rep.foto_data_url && rep.foto_data_url !== 'false') || (rep.fotos && rep.fotos.length > 0) ? (
                        <img
                          src={rep.foto_data_url && rep.foto_data_url !== 'false' ? rep.foto_data_url : rep.fotos![0]}
                          alt="Evidencia"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Leaf className="w-6 h-6 text-slate-400" />
                      )}
                    </div>

                    {/* Textos y Etiquetas */}
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {codExp}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          {rep.tipo}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            rep.prioridad === 'ALTA'
                              ? 'bg-red-100 text-red-800'
                              : rep.prioridad === 'MEDIA'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {rep.prioridad}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-700">{rep.perfil}</span>
                        <span>·</span>
                        <span>{rep.sector}</span>
                        <span>·</span>
                        <span className="font-mono text-slate-500">
                          {formatCoordBrand(rep.lat, rep.lon)} (±{rep.accuracy}m)
                        </span>
                      </div>

                      {rep.descripcion && (
                        <p className="text-xs text-slate-500 line-clamp-1 italic">
                          "{rep.descripcion}"
                        </p>
                      )}

                      {/* IA Diagnostic badge */}
                      <div className="flex items-center gap-2 pt-0.5">
                        <span className="text-[10px] text-cyan-900 bg-cyan-50 border border-cyan-100 px-2 py-0.5 rounded-md font-medium">
                          IA Score: {rep.ia_confidence_score}/100 · {rep.ia_detalle || 'Inspeccionado'}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {formatFechaBrand(rep.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Acciones y Selector de Estado C.R.A. */}
                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <div className="flex flex-col items-end">
                      <label htmlFor={`estado-${rep.local_id}`} className="sr-only">
                        Estado C.R.A.
                      </label>
                      <select
                        id={`estado-${rep.local_id}`}
                        value={rep.estado_cra}
                        disabled={isUpdating}
                        onChange={(e) => cambiarEstado(rep, e.target.value)}
                        className={`text-xs font-bold rounded-lg px-2.5 py-1.5 border transition cursor-pointer ${
                          rep.estado_cra === 'validado'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                            : rep.estado_cra === 'en_inspeccion'
                            ? 'bg-amber-50 text-amber-800 border-amber-300'
                            : rep.estado_cra === 'atendido'
                            ? 'bg-blue-50 text-blue-800 border-blue-300'
                            : rep.estado_cra === 'descartado'
                            ? 'bg-slate-100 text-slate-600 border-slate-300'
                            : 'bg-red-50 text-red-800 border-red-300'
                        }`}
                      >
                        {ESTADOS_BACKEND.map((est) => (
                          <option key={est.value} value={est.value}>
                            {est.label}
                          </option>
                        ))}
                      </select>
                      {isUpdating && (
                        <span className="text-[10px] text-slate-400 mt-0.5">Guardando...</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setModalRep(rep)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--acento)] hover:bg-emerald-800 text-white text-xs font-semibold transition shadow-xs cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver Expediente</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lista de Chequeo Oficial C.R.A. (Resolución 1263 / 2018) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <h3 className="titulo-2 text-slate-900 text-base flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[var(--acento)]" />
          <span>Protocolos de Verificación de Campo (Resolución C.R.A. 1263 de 2018)</span>
        </h3>
        <p className="cuerpo-chico text-slate-600 text-xs">
          Criterios obligatorios para la apertura formal de expedientes sancionatorios ambientales.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {Object.entries(checklists).map(([titulo, items]) => (
            <div
              key={titulo}
              className="bg-slate-50 border border-slate-200 rounded-xl p-3"
            >
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 mb-1.5">
                {titulo}
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-xs text-slate-600">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* MODAL DETALLE DE EXPEDIENTE OFICIAL */}
      {modalRep && (
        <div
          className="fixed inset-0 bg-[#10293a]/70 backdrop-blur-xs grid place-items-center p-3 sm:p-4 z-50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto shadow-2xl my-auto"
          >
            {/* Header del Modal */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200 sticky top-0 bg-white z-10">
              <div>
                <span className="font-mono text-xs font-bold text-[var(--acento)] block">
                  {formatCodigoExpediente(modalRep.local_id, modalRep.remote_id)}
                </span>
                <h3 className="font-bold text-slate-900 text-base">
                  {modalRep.tipo} · {modalRep.sector}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalRep(null)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" strokeWidth={2} />
              </button>
            </div>

            {/* Contenido del Expediente */}
            <div className="p-4 sm:p-5 space-y-3.5 text-xs text-slate-700">
              {/* Evidencia Multimedia (Video y/o Fotos) */}
              <div className="space-y-3">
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
                        src={modalRep.video_data_url}
                        controls
                        playsInline
                        className="w-full max-h-64 object-contain bg-black"
                      />
                    </div>
                  </div>
                )}

                {modalRep.fotos && modalRep.fotos.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span className="flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-slate-700" />
                        Evidencia Fotográfica ({modalRep.fotos.length} fotos adjuntas)
                      </span>
                    </div>
                    <div className={`grid gap-2 ${modalRep.fotos.length === 1 ? 'grid-cols-1' : modalRep.fotos.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                      {modalRep.fotos.map((f, i) => (
                        <div key={i} className="relative rounded-xl overflow-hidden border border-slate-200 aspect-square bg-slate-900 group">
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
                    <img
                      src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
                      alt="Sello Vigía Manglar"
                      className="w-8 h-8 absolute top-3 right-3 opacity-90 drop-shadow-md"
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
              </div>

              {/* Transcripción de Voz si fue grabado con manos libres */}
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
                  <strong className="text-slate-900 font-bold">{modalRep.perfil}</strong>
                </div>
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

              {/* Botones de Cambio Rápido de Estado Institucional */}
              <div className="pt-2 border-t border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Resolución del Expediente:
                </span>
                <div className="grid grid-cols-3 gap-2">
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
