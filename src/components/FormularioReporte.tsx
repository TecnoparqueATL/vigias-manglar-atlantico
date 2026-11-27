'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { Award, Camera, CheckCircle2, LocateFixed, MapPin, Save, ShieldAlert } from 'lucide-react';
import { evaluarUbicacionOffline } from '@/lib/geo';
import { guardarReporteLocal } from '@/lib/indexeddb';
import type { EvaluacionEspacial, ReporteCiudadano, SectorResumen } from '@/lib/types';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-60 w-full rounded-lg border border-[#e2e8e2] bg-[#f8faf8] grid place-items-center text-xs text-[#6b786e]">
      Cargando mapa...
    </div>
  ),
});

interface FormularioReporteProps {
  sectores: SectorResumen[];
  manglarGeo: GeoJSON.GeoJsonObject | null;
  riesgoGeo: GeoJSON.GeoJsonObject | null;
  totalReportes: number;
  reportes: ReporteCiudadano[];
  onSaved: (reporte: ReporteCiudadano) => Promise<void>;
  onNotify: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

function compressImage(file: File, maxW: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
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
      img.src = String(ev.target?.result || '');
    };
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
  manglarGeo,
  riesgoGeo,
  totalReportes,
  reportes,
  onSaved,
  onNotify,
}: FormularioReporteProps) {
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [evalEsp, setEvalEsp] = useState<EvaluacionEspacial | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Sin GPS');
  const [tipo, setTipo] = useState('Tala de mangle');
  const [perfil, setPerfil] = useState('Pescador / Comunidad local');
  const [descripcion, setDescripcion] = useState('');
  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [fotoHash, setFotoHash] = useState<string | null>(null);
  const [iaScore, setIaScore] = useState<number | null>(null);
  const [iaDetalle, setIaDetalle] = useState('Sin foto adjunta');
  const [feedback, setFeedback] = useState<string | null>(null);

  const aplicarCoordenadas = (lat: number, lon: number, accuracy: number) => {
    const next = {
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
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
    setGpsStatus(`Confiabilidad ${res.confiabilidad_gps}`);
  };

  const capturarGPS = () => {
    if (!navigator.geolocation) {
      onNotify('Tu navegador no soporta geolocalización.', 'err');
      return;
    }
    setGpsStatus('Buscando satélites...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        aplicarCoordenadas(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        onNotify('Coordenadas GNSS capturadas.');
      },
      (err) => {
        setGpsStatus(`Error GPS (${err.code})`);
        onNotify('No se pudo obtener GPS. Puedes usar Simular sector o arrastrar el pin.', 'warn');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImage(file, 1200, 0.78);
    setFotoDataUrl(dataUrl);
    setFotoHash(simpleHash(dataUrl));

    const img = new Image();
    img.onload = () => {
      const ratio = img.width / (img.height || 1);
      let score = 88;
      let msg = 'Evidencia apta (formato cámara y resolución válida). Lista para verificación IA.';
      if (img.width < 320 || img.height < 240) {
        score = 42;
        msg = 'Resolución muy baja (<320px). Posible rechazo en filtro anti-sabotaje.';
      } else if (ratio < 0.5 || ratio > 2.4) {
        score = 55;
        msg = 'Relación de aspecto atípica (posible captura de pantalla).';
      }
      setIaScore(score);
      setIaDetalle(msg);
    };
    img.src = dataUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coords) {
      onNotify('Captura tu ubicación GPS o selecciona un sector demo primero.', 'warn');
      return;
    }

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
      ia_confidence_score: iaScore ?? 75,
      ia_detalle: iaDetalle,
      estado_cra: 'Propuesta',
      sync_status: 'pendiente',
    };

    await guardarReporteLocal(reporte);
    await onSaved(reporte);

    setDescripcion('');
    setFotoDataUrl(null);
    setIaScore(null);
    setFeedback(
      navigator.onLine
        ? 'Reporte guardado localmente y enviado/encolado para el panel C.R.A.'
        : 'Sin internet: reporte guardado en IndexedDB. Se sincronizará automáticamente al recuperar señal.'
    );
    onNotify('Reporte registrado en la plataforma.');
  };

  const medallas: string[] = [];
  if (totalReportes >= 1) medallas.push('Primer Vigía');
  if (reportes.some((r) => r.sector.includes('Mallorquín'))) medallas.push('Custodio de Mallorquín');
  if (reportes.some((r) => r.sector.includes('Balboa'))) medallas.push('Defensor de Balboa');
  if (reportes.some((r) => r.sector.includes('Totumo'))) medallas.push('Guardián del Totumo');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Columna 1: GPS y Mapa */}
      <div className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#e2e8e2]">
          <h2 className="text-base font-black text-[#253526] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#4b9e55]" />
            1. Ubicación GNSS y Cruce Espacial
          </h2>
          <span
            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
              evalEsp?.confiabilidad_gps === 'ALTA'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                : evalEsp?.confiabilidad_gps === 'BAJA'
                ? 'bg-red-50 text-red-800 border-red-300'
                : 'bg-slate-100 text-slate-700 border-slate-200'
            }`}
          >
            {gpsStatus}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          <button
            type="button"
            onClick={capturarGPS}
            className="inline-flex items-center gap-1.5 bg-[#4b9e55] hover:bg-[#3ca348] text-white font-bold text-xs uppercase tracking-wide px-3.5 py-2.5 rounded-md transition cursor-pointer"
          >
            <LocateFixed className="w-4 h-4" />
            Capturar GPS Alta Precisión
          </button>

          <select
            onChange={(e) => {
              if (!e.target.value) return;
              const s = sectores[Number(e.target.value)];
              if (s) aplicarCoordenadas(s.centro_wgs84.lat, s.centro_wgs84.lon, 8);
            }}
            className="bg-white border border-[#cfd8d0] rounded-md px-3 py-2 text-xs font-semibold text-[#242424]"
            defaultValue=""
          >
            <option value="">Simular sector (demo)...</option>
            {sectores.map((s, idx) => (
              <option key={s.zona} value={String(idx)}>
                Demo: {s.sector}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2 bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-3 mb-3">
          <div>
            <small className="block text-[11px] uppercase text-[#6b786e]">Latitud</small>
            <strong className="text-sm font-bold text-[#253526] tabular-nums">
              {coords ? coords.lat.toFixed(6) : '—'}
            </strong>
          </div>
          <div>
            <small className="block text-[11px] uppercase text-[#6b786e]">Longitud</small>
            <strong className="text-sm font-bold text-[#253526] tabular-nums">
              {coords ? coords.lon.toFixed(6) : '—'}
            </strong>
          </div>
          <div>
            <small className="block text-[11px] uppercase text-[#6b786e]">Precisión</small>
            <strong className="text-sm font-bold text-[#253526] tabular-nums">
              {coords ? `±${coords.accuracy} m` : '—'}
            </strong>
          </div>
        </div>

        <div className="bg-[#eef7ef] border-l-4 border-[#4b9e55] rounded-r-md p-3 mb-3 text-xs">
          {evalEsp ? (
            <div>
              <div className="font-bold text-[#253526]">
                Sector: {evalEsp.sector} ({evalEsp.distancia_sector_km} km del centro)
              </div>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-full font-bold ${
                    evalEsp.prioridad === 'ALTA'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Prioridad {evalEsp.prioridad}
                </span>
                <span className="text-[#4a554c]">{evalEsp.etiqueta_zona}</span>
              </div>
            </div>
          ) : (
            <span className="text-[#4a554c]">
              Captura tu ubicación o arrastra el pin en el mapa para validar si estás dentro de los polígonos oficiales de la C.R.A.
            </span>
          )}
        </div>

        <MapaManglar
          mode="mini"
          manglarGeo={manglarGeo}
          markerPos={coords ? [coords.lat, coords.lon] : null}
          onMarkerDrag={(lat, lon) => aplicarCoordenadas(lat, lon, coords?.accuracy ?? 12)}
        />
        <p className="text-xs text-[#6b786e] mt-2">
          Puedes arrastrar el pin verde para ajustar tu punto exacto si el dosel del manglar dispersa la señal.
        </p>
      </div>

      {/* Columna 2: Formulario Ciudadano */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#e2e8e2] rounded-xl p-5 shadow-sm flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e2e8e2]">
          <h2 className="text-base font-black text-[#253526] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#4b9e55]" />
            2. Evidencia y Reporte
          </h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
            Offline-Ready
          </span>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[#253526]">Categoría de novedad *</span>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            required
            className="bg-white border border-[#cfd8d0] rounded-md px-3 py-2 text-sm"
          >
            <option value="Tala de mangle">Tala de mangle</option>
            <option value="Vertimiento o contaminación hídrica">Vertimiento o contaminación hídrica</option>
            <option value="Quema / Conato de incendio">Quema / Conato de incendio</option>
            <option value="Taponamiento de caños o esteros">Taponamiento de caños o esteros</option>
            <option value="Residuos sólidos / Basura">Residuos sólidos / Basura</option>
            <option value="Monitoreo positivo (fauna, floración, conteo de plántulas)">
              Monitoreo positivo (fauna, floración, plántulas)
            </option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[#253526]">Perfil del vigía *</span>
          <select
            value={perfil}
            onChange={(e) => setPerfil(e.target.value)}
            required
            className="bg-white border border-[#cfd8d0] rounded-md px-3 py-2 text-sm"
          >
            <option value="Pescador / Comunidad local">Pescador / Comunidad local</option>
            <option value="Colegio / Proyecto PRAE">Colegio / Proyecto PRAE</option>
            <option value="Visitante / Turista">Visitante / Turista</option>
            <option value="Vigía ambiental">Vigía ambiental</option>
            <option value="Funcionario C.R.A.">Funcionario C.R.A.</option>
          </select>
        </label>

        <div className="flex items-center justify-between flex-wrap gap-2 bg-[#eef7ef] border border-[#cfe6d2] rounded-md px-3 py-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#253526]">
            <Award className="w-4 h-4 text-[#4b9e55]" />
            Reportes comunitarios: {totalReportes}
          </span>
          <div className="flex flex-wrap gap-1">
            {medallas.map((m) => (
              <span
                key={m}
                className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px]"
              >
                {m}
              </span>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[#253526]">Descripción breve *</span>
          <textarea
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            required
            placeholder="Ej: Se observa relleno con escombros en el borde de la ciénaga..."
            className="bg-white border border-[#cfd8d0] rounded-md px-3 py-2 text-sm"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[#253526] inline-flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[#4b9e55]" />
            Fotografía de evidencia (Filtro anti-sabotaje)
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFoto}
            className="text-xs text-[#4a554c]"
          />
        </label>

        {fotoDataUrl && (
          <div className="bg-[#f8faf8] border border-[#e2e8e2] rounded-lg p-2.5">
            <img
              src={fotoDataUrl}
              alt="Vista previa de evidencia"
              className="w-full max-h-48 object-cover rounded-md"
            />
            <p className="text-xs font-bold text-[#253526] mt-2">
              Puntaje preliminar: {iaScore}/100 · {iaDetalle}
            </p>
          </div>
        )}

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 bg-[#ecb338] hover:bg-[#d9a026] text-[#191612] font-bold text-sm uppercase tracking-wide py-3 rounded-md transition cursor-pointer"
        >
          <Save className="w-4 h-4" />
          Guardar Reporte (Offline / Enviar)
        </button>

        {feedback && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-[#4b9e55] text-emerald-900 rounded-md p-3 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#4b9e55]" />
            <span>{feedback}</span>
          </div>
        )}
      </form>
    </div>
  );
}
