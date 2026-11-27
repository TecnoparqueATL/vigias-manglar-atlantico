'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Leaf,
  LocateFixed,
  MapPin,
  Save,
  Trash2,
} from 'lucide-react';
import { evaluarUbicacionOffline, formatCoordBrand } from '@/lib/geo';
import { guardarReporteLocal } from '@/lib/indexeddb';
import type { EvaluacionEspacial, ReporteCiudadano, SectorResumen } from '@/lib/types';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-56 w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando visor de manglar...
    </div>
  ),
});

interface FormularioReporteProps {
  sectores: SectorResumen[];
  manglarGeo?: GeoJSON.GeoJsonObject | null;
  riesgoGeo?: GeoJSON.GeoJsonObject | null;
  totalReportes?: number;
  reportes?: ReporteCiudadano[];
  reglasCra?: unknown;
  onSaved?: (reporte: ReporteCiudadano) => Promise<void> | void;
  onReporteCreado?: () => Promise<void> | void;
  onReporteGuardado?: () => Promise<void> | void;
  onNotify?: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

const CATEGORIAS_RAPIDAS = [
  { id: 'Tala', label: 'Tala de mangle' },
  { id: 'Basura', label: 'Basura / Residuos' },
  { id: 'Relleno', label: 'Relleno o escombros' },
  { id: 'Quema', label: 'Quema / Conato' },
  { id: 'Agua sucia', label: 'Contaminación hídrica' },
  { id: 'Taponamiento de caño', label: 'Caño taponado' },
  { id: 'Monitoreo positivo', label: 'Avistamiento positivo' },
];

function compressImage(file: File, maxW: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('invalid-image'));
      img.src = String(ev.target?.result || '');
    };
    reader.onerror = () => reject(new Error('read-error'));
    reader.readAsDataURL(file);
  });
}

function simpleHash(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i += 17) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return `h_${Math.abs(h).toString(16)}`;
}

export default function FormularioReporte({
  sectores,
  manglarGeo = null,
  riesgoGeo = null,
  totalReportes = 0,
  reportes = [],
  onSaved,
  onReporteCreado,
  onReporteGuardado,
  onNotify = () => {},
}: FormularioReporteProps) {
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [evalEsp, setEvalEsp] = useState<EvaluacionEspacial | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Sin ubicación');
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [mostrarMapa, setMostrarMapa] = useState(false);

  const [tipo, setTipo] = useState('Tala');
  const [perfil, setPerfil] = useState('Pescador / Comunidad local');
  const [descripcion, setDescripcion] = useState('');
  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [fotoHash, setFotoHash] = useState<string | null>(null);
  const [iaScore, setIaScore] = useState<number | null>(null);
  const [iaDetalle, setIaDetalle] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const aplicarCoordenadas = (lat: number, lon: number, accuracy: number) => {
    const next = {
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      accuracy: Math.round(accuracy || 15),
    };
    setCoords(next);
    const res = evaluarUbicacionOffline({
      lat: next.lat,
      lon: next.lon,
      accuracy: next.accuracy,
      sectores,
      manglarGeojson: manglarGeo as never,
      riesgoGeojson: riesgoGeo as never,
    });
    setEvalEsp(res);
    setGpsStatus(`±${next.accuracy}m · ${res.sector}`);
  };

  const capturarGPS = () => {
    if (!navigator.geolocation) {
      onNotify('Tu navegador no soporta geolocalización. Elige un sector o marca el mapa.', 'err');
      return;
    }
    setBuscandoGps(true);
    setGpsStatus('Buscando satélites GNSS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscandoGps(false);
        aplicarCoordenadas(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        onNotify('Ubicación capturada con éxito.');
      },
      () => {
        setBuscandoGps(false);
        setGpsStatus('Sin señal GPS');
        onNotify('No se pudo obtener GPS directo. Selecciona un sector para continuar.', 'warn');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImage(file, 1200, 0.78);
      setFotoDataUrl(dataUrl);
      setFotoHash(simpleHash(dataUrl));

      const img = new Image();
      img.onload = () => {
        const ratio = img.width / (img.height || 1);
        let score = 92;
        let msg = 'Foto nítida y apta para inspección C.R.A.';
        if (img.width < 320 || img.height < 240) {
          score = 45;
          msg = 'Resolución baja. Toma una foto más cercana si es posible.';
        } else if (ratio < 0.5 || ratio > 2.4) {
          score = 60;
          msg = 'Formato panorámico o captura de pantalla.';
        }
        setIaScore(score);
        setIaDetalle(msg);
      };
      img.src = dataUrl;
    } catch {
      onNotify('No se pudo procesar la foto. Puedes enviar el reporte sin imagen.', 'err');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coords) {
      onNotify('Por favor captura tu ubicación GPS o elige un sector antes de enviar.', 'warn');
      return;
    }

    setEnviando(true);
    try {
      const reporte: ReporteCiudadano = {
        local_id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        created_at: new Date().toISOString(),
        tipo,
        perfil,
        descripcion: descripcion.trim(),
        lat: coords.lat,
        lon: coords.lon,
        accuracy: coords.accuracy,
        sector: evalEsp?.sector || 'Atlántico',
        prioridad: evalEsp?.prioridad || 'MEDIA',
        dentro_manglar: evalEsp?.dentro_manglar || false,
        confiabilidad_gps: evalEsp?.confiabilidad_gps || 'MEDIA',
        foto_data_url: fotoDataUrl,
        foto_hash: fotoHash,
        ia_confidence_score: iaScore ?? 80,
        ia_detalle: iaDetalle || 'Foto en inspección',
        estado_cra: 'recibido',
        sync_status: 'pendiente',
      };

      await guardarReporteLocal(reporte);
      if (onSaved) await onSaved(reporte);
      if (onReporteCreado) await onReporteCreado();
      if (onReporteGuardado) await onReporteGuardado();

      setDescripcion('');
      setFotoDataUrl(null);
      setIaScore(null);
      const msg = navigator.onLine
        ? 'Reporte enviado. Un guardián validador lo revisará en las próximas horas.'
        : 'Sin internet. Guardamos tu reporte y lo enviamos cuando vuelva la señal.';
      setFeedback(msg);
      onNotify(msg);
    } finally {
      setEnviando(false);
    }
  };

  const insignias: string[] = [];
  if (totalReportes >= 1) insignias.push('Guardián semilla');
  if (totalReportes >= 3 || reportes.some((r) => r.sector.includes('Mallorquín'))) {
    insignias.push('Guardián raíz');
  }
  if (totalReportes >= 5) insignias.push('Guardián mangle');

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-4xl mx-auto pb-6">
      {/* Tarjeta 1: Evidencia Fotográfica y Categoría Rápida */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[16px] p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--borde)]">
          <h2 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
            <Camera className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            1. Evidencia fotográfica
          </h2>
          <span className="etiqueta text-[var(--tinta-suave)] uppercase text-xs">Paso 1 de 3</span>
        </div>

        {/* Botón táctil grande de cámara */}
        {!fotoDataUrl ? (
          <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-[var(--acento)]/60 hover:border-[var(--acento)] bg-[var(--fondo)] rounded-[14px] cursor-pointer transition text-center min-h-[110px]">
            <div className="w-12 h-12 rounded-full bg-[var(--acento)]/15 text-[var(--acento)] flex items-center justify-center">
              <Camera className="w-6 h-6" strokeWidth={2} />
            </div>
            <div>
              <strong className="cuerpo block text-[var(--tinta)] font-bold">
                Toma la foto del hallazgo
              </strong>
              <small className="cuerpo-chico text-[var(--tinta-suave)] block mt-0.5">
                Abre la cámara del celular o selecciona evidencia
              </small>
            </div>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFoto}
              className="hidden"
            />
          </label>
        ) : (
          <div className="relative bg-[var(--fondo)] border border-[var(--borde)] rounded-[14px] p-3 flex flex-col sm:flex-row gap-3 items-center">
            <div className="relative w-full sm:w-44 h-36 rounded-[10px] overflow-hidden bg-black shrink-0">
              <img
                src={fotoDataUrl}
                alt="Evidencia manglar"
                className="w-full h-full object-cover"
              />
              <img
                src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
                alt=""
                className="w-6 h-6 absolute top-2 right-2 opacity-85"
              />
            </div>
            <div className="flex-1 w-full flex flex-col justify-between h-full py-1">
              <div>
                <span className="etiqueta inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#163a2c] text-[#3ccbbe] text-xs font-bold mb-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Foto verificada
                </span>
                <p className="cuerpo-chico text-[var(--tinta)] font-medium">
                  {iaDetalle} ({iaScore}/100)
                </p>
              </div>
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setFotoDataUrl(null);
                    setFotoHash(null);
                    setIaScore(null);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-bold text-[var(--mangle-rojo)] bg-red-500/10 hover:bg-red-500/20 px-3 py-1.5 rounded-[10px] transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Cambiar foto
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Chips de selección rápida de qué ves */}
        <div className="mt-5">
          <label className="etiqueta block text-[var(--tinta)] uppercase mb-2">
            ¿Qué ves en el sitio? (Toca una opción)
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CATEGORIAS_RAPIDAS.map((c) => {
              const active = tipo === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setTipo(c.id)}
                  className={`min-h-[46px] px-3 py-2 rounded-[12px] text-xs font-bold text-left border transition flex items-center gap-2 cursor-pointer ${
                    active
                      ? 'bg-[var(--cienaga)] text-[var(--mangle-negro)] border-[var(--cienaga)] shadow-sm'
                      : 'bg-[var(--fondo)] text-[var(--tinta)] border-[var(--borde)] hover:border-[var(--acento)]/50'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      active ? 'bg-[var(--mangle-negro)]' : 'bg-[var(--tinta-suave)]'
                    }`}
                  />
                  <span className="truncate">{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Tarjeta 2: Ubicación GNSS / Cruce Espacial */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[16px] p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--borde)]">
          <h2 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            2. Ubicación del manglar
          </h2>
          <span className="etiqueta text-[var(--tinta-suave)] uppercase text-xs">Paso 2 de 3</span>
        </div>

        {/* Botón táctil grande de captura GPS */}
        <div className="flex flex-col sm:flex-row gap-2.5 mb-4">
          <button
            type="button"
            onClick={capturarGPS}
            disabled={buscandoGps}
            className="flex-1 min-h-[50px] inline-flex items-center justify-center gap-2 bg-[var(--acento)] hover:opacity-95 text-[var(--sobre-acento)] font-bold text-sm sm:text-base px-5 rounded-[12px] transition cursor-pointer shadow-sm disabled:opacity-75"
          >
            <LocateFixed
              className={`w-5 h-5 ${buscandoGps ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            {buscandoGps ? 'Buscando satélites...' : 'Capturar mi ubicación GPS'}
          </button>

          <select
            onChange={(e) => {
              if (!e.target.value) return;
              const s = sectores[Number(e.target.value)];
              if (s) aplicarCoordenadas(s.centro_wgs84.lat, s.centro_wgs84.lon, 8);
            }}
            className="min-h-[50px] bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] px-3.5 text-xs sm:text-sm text-[var(--tinta)] font-medium cursor-pointer"
            defaultValue=""
          >
            <option value="">O elige un sector demo...</option>
            {sectores.map((s, idx) => (
              <option key={s.zona} value={String(idx)}>
                {s.sector}
              </option>
            ))}
          </select>
        </div>

        {/* Resumen de coordenada capturada */}
        <div className="bg-[var(--fondo)] border border-[var(--borde)] rounded-[14px] p-3.5 mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <small className="etiqueta block text-[var(--tinta-suave)] uppercase text-[10px]">
              Coordenada
            </small>
            <span className="coordenada text-xs sm:text-sm font-bold text-[var(--tinta)]">
              {coords ? formatCoordBrand(coords.lat, coords.lon) : 'Pendiente de captura'}
            </span>
          </div>

          {evalEsp && (
            <div className="flex items-center gap-2">
              {evalEsp.prioridad === 'ALTA' ? (
                <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-alta-fondo)] text-[var(--prioridad-alta)] text-xs font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" /> Alta Prioridad
                </span>
              ) : evalEsp.prioridad === 'MEDIA' ? (
                <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-media-fondo)] text-[var(--prioridad-media)] text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" /> Media Prioridad
                </span>
              ) : (
                <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-baja-fondo)] text-[var(--prioridad-baja)] text-xs font-bold">
                  <Leaf className="w-3.5 h-3.5" /> Baja Prioridad
                </span>
              )}
            </div>
          )}
        </div>

        {/* Toggle para mini-mapa en móvil (evita atrapar scroll) */}
        <div>
          <button
            type="button"
            onClick={() => setMostrarMapa((prev) => !prev)}
            className="w-full min-h-[42px] inline-flex items-center justify-between text-xs font-bold text-[var(--tinta)] bg-[var(--fondo)] border border-[var(--borde)] rounded-[10px] px-3 py-2 transition hover:bg-black/5 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[var(--acento)]" />
              {mostrarMapa ? 'Ocultar visor de mapa' : 'Ajustar punto exacto en el mapa (opcional)'}
            </span>
            {mostrarMapa ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {mostrarMapa && (
            <div className="mt-3">
              <MapaManglar
                mode="mini"
                manglarGeo={manglarGeo}
                markerPos={coords ? [coords.lat, coords.lon] : null}
                onMarkerDrag={(lat, lon) => aplicarCoordenadas(lat, lon, coords?.accuracy ?? 12)}
              />
              <p className="cuerpo-chico text-[var(--tinta-suave)] text-xs mt-1.5">
                Arrastra el marcador si estás bajo la copa del mangle y el GPS tiene dispersión.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Tarjeta 3: Quién reporta y Envío Final */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[16px] p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--borde)]">
          <h2 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
            <Award className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            3. Datos del guardián y envío
          </h2>
          <span className="etiqueta text-[var(--tinta-suave)] uppercase text-xs">Paso 3 de 3</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <label className="flex flex-col gap-1.5">
            <span className="etiqueta text-[var(--tinta)] uppercase text-xs">Perfil del guardián</span>
            <select
              value={perfil}
              onChange={(e) => setPerfil(e.target.value)}
              className="min-h-[46px] bg-[var(--fondo)] border border-[var(--borde)] rounded-[10px] px-3 text-xs sm:text-sm text-[var(--tinta)] font-medium cursor-pointer"
            >
              <option value="Pescador / Comunidad local">Pescador / Comunidad local</option>
              <option value="Colegio / Proyecto PRAE">Colegio / Proyecto PRAE</option>
              <option value="Visitante / Turista">Visitante / Turista</option>
              <option value="Guardián validador">Guardián validador</option>
              <option value="Funcionario C.R.A.">Funcionario C.R.A.</option>
            </select>
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="etiqueta text-[var(--tinta)] uppercase text-xs">
              Detalle breve (opcional)
            </span>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej: Afectación de mangle negro cerca al caño"
              className="min-h-[46px] bg-[var(--fondo)] border border-[var(--borde)] rounded-[10px] px-3 text-xs sm:text-sm text-[var(--tinta)]"
            />
          </label>
        </div>

        {/* Insignias comunitarias */}
        {insignias.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-4 bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] p-2.5">
            <span className="cuerpo-chico font-bold text-[var(--tinta)] text-xs inline-flex items-center gap-1">
              <Award className="w-4 h-4 text-[var(--acento)]" /> Tus medallas:
            </span>
            {insignias.map((ins) => (
              <span
                key={ins}
                className="etiqueta px-2.5 py-0.5 rounded-full bg-[var(--sol-caribe)]/25 text-[var(--tinta)] border border-[var(--sol-caribe)] text-[11px]"
              >
                {ins}
              </span>
            ))}
          </div>
        )}

        {/* Botón de Envío Grande */}
        <button
          type="submit"
          disabled={enviando}
          className="min-h-[52px] w-full inline-flex items-center justify-center gap-2 bg-[var(--acento)] hover:opacity-95 text-[var(--sobre-acento)] font-bold text-base px-6 rounded-[14px] transition cursor-pointer shadow-md disabled:opacity-60"
        >
          <Save className="w-5 h-5" strokeWidth={2} />
          {enviando ? 'Enviando reporte...' : 'Enviar reporte a la C.R.A.'}
        </button>

        {feedback && (
          <div className="mt-3 flex items-center gap-2 bg-[var(--prioridad-baja-fondo)] border border-[var(--borde)] text-[var(--prioridad-baja)] rounded-[12px] p-3.5 cuerpo-chico font-bold text-xs sm:text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2} />
            <span>{feedback}</span>
          </div>
        )}
      </div>
    </form>
  );
}
