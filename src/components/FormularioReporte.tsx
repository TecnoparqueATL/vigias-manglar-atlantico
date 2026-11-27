'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Leaf,
  LocateFixed,
  MapPin,
  Save,
} from 'lucide-react';
import { evaluarUbicacionOffline, formatCoordBrand } from '@/lib/geo';
import { guardarReporteLocal } from '@/lib/indexeddb';
import type { EvaluacionEspacial, ReporteCiudadano, SectorResumen } from '@/lib/types';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-60 w-full rounded-[12px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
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
  manglarGeo,
  riesgoGeo,
  totalReportes,
  reportes,
  onSaved,
  onNotify,
}: FormularioReporteProps) {
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [evalEsp, setEvalEsp] = useState<EvaluacionEspacial | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Sin ubicación');
  const [tipo, setTipo] = useState('Tala');
  const [perfil, setPerfil] = useState('Pescador / Comunidad local');
  const [descripcion, setDescripcion] = useState('');
  const [fotoDataUrl, setFotoDataUrl] = useState<string | null>(null);
  const [fotoHash, setFotoHash] = useState<string | null>(null);
  const [iaScore, setIaScore] = useState<number | null>(null);
  const [iaDetalle, setIaDetalle] = useState('Sin foto adjunta');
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
    setGpsStatus(`Confiabilidad ${res.confiabilidad_gps}`);
  };

  const capturarGPS = () => {
    if (!navigator.geolocation) {
      onNotify('Tu navegador no soporta geolocalización. Marca el lugar en el mapa.', 'err');
      return;
    }
    setGpsStatus('Buscando señal...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        aplicarCoordenadas(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        onNotify('Ubicación marcada.');
      },
      () => {
        setGpsStatus('Sin señal GPS');
        onNotify('No se pudo obtener GPS. Selecciona un sector o arrastra el pin en el mapa.', 'warn');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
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
        let score = 88;
        let msg = 'Foto clara y lista para revisión.';
        if (img.width < 320 || img.height < 240) {
          score = 42;
          msg = 'Resolución baja. Toma una foto más nítida si puedes.';
        } else if (ratio < 0.5 || ratio > 2.4) {
          score = 55;
          msg = 'Formato inusual (posible captura de pantalla).';
        }
        setIaScore(score);
        setIaDetalle(msg);
      };
      img.src = dataUrl;
    } catch {
      onNotify('La foto no se pudo cargar. Inténtalo de nuevo o envía el reporte sin foto.', 'err');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coords) {
      onNotify('Marca el lugar en el mapa o captura tu GPS antes de enviar.', 'warn');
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
      estado_cra: 'recibido',
      sync_status: 'pendiente',
    };

    await guardarReporteLocal(reporte);
    await onSaved(reporte);

    setDescripcion('');
    setFotoDataUrl(null);
    setIaScore(null);
    const msg = navigator.onLine
      ? 'Reporte enviado. Un guardián validador lo revisará en las próximas horas.'
      : 'Sin internet. Guardamos tu reporte y lo enviamos cuando vuelva la señal.';
    setFeedback(msg);
    onNotify(msg);
  };

  const insignias: string[] = [];
  if (totalReportes >= 1) insignias.push('Guardián semilla');
  if (totalReportes >= 3 || reportes.some((r) => r.sector.includes('Mallorquín'))) {
    insignias.push('Guardián raíz');
  }
  if (totalReportes >= 5) insignias.push('Guardián mangle');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Paso 1: Marca el lugar */}
      <div className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[var(--borde)]">
          <h2 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            1. Marca el lugar
          </h2>
          <span className="etiqueta px-3 py-1 rounded-full bg-[var(--fondo)] text-[var(--tinta-suave)] border border-[var(--borde)]">
            {gpsStatus}
          </span>
        </div>

        <div className="flex flex-wrap gap-2 mb-4">
          <button
            type="button"
            onClick={capturarGPS}
            className="min-h-[48px] inline-flex items-center gap-2 bg-[var(--acento)] hover:opacity-95 text-[var(--sobre-acento)] font-bold text-sm px-4 rounded-[12px] transition cursor-pointer"
          >
            <LocateFixed className="w-5 h-5" strokeWidth={2} />
            Capturar ubicación
          </button>

          <select
            onChange={(e) => {
              if (!e.target.value) return;
              const s = sectores[Number(e.target.value)];
              if (s) aplicarCoordenadas(s.centro_wgs84.lat, s.centro_wgs84.lon, 8);
            }}
            className="min-h-[48px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] px-3 text-sm text-[var(--tinta)]"
            defaultValue=""
          >
            <option value="">Elegir sector para prueba...</option>
            {sectores.map((s, idx) => (
              <option key={s.zona} value={String(idx)}>
                {s.sector}
              </option>
            ))}
          </select>
        </div>

        <div className="bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] p-3 mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <small className="etiqueta block text-[var(--tinta-suave)] uppercase">Coordenada</small>
            <span className="coordenada font-semibold text-[var(--tinta)]">
              {coords ? formatCoordBrand(coords.lat, coords.lon) : 'Sin coordenadas'}
            </span>
          </div>
          <div>
            <small className="etiqueta block text-[var(--tinta-suave)] uppercase">Precisión</small>
            <span className="coordenada font-semibold text-[var(--tinta)]">
              {coords ? `±${coords.accuracy} m` : '—'}
            </span>
          </div>
        </div>

        <div className="bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] p-3 mb-4">
          {evalEsp ? (
            <div className="space-y-1.5">
              <div className="cuerpo-chico font-bold text-[var(--tinta)]">{evalEsp.sector}</div>
              <div className="flex items-center gap-2 flex-wrap">
                {evalEsp.prioridad === 'ALTA' ? (
                  <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-alta-fondo)] text-[var(--prioridad-alta)]">
                    <AlertTriangle className="w-4 h-4" strokeWidth={2} />
                    Prioridad Alta
                  </span>
                ) : evalEsp.prioridad === 'MEDIA' ? (
                  <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-media-fondo)] text-[var(--prioridad-media)]">
                    <Clock className="w-4 h-4" strokeWidth={2} />
                    Prioridad Media
                  </span>
                ) : (
                  <span className="etiqueta inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--prioridad-baja-fondo)] text-[var(--prioridad-baja)]">
                    <Leaf className="w-4 h-4" strokeWidth={2} />
                    Prioridad Baja
                  </span>
                )}
                <span className="cuerpo-chico text-[var(--tinta-suave)]">
                  {evalEsp.etiqueta_zona}
                </span>
              </div>
            </div>
          ) : (
            <p className="cuerpo-chico text-[var(--tinta-suave)]">
              Captura tu ubicación o arrastra el pin en el mapa para validar el sector de manglar.
            </p>
          )}
        </div>

        <MapaManglar
          mode="mini"
          manglarGeo={manglarGeo}
          markerPos={coords ? [coords.lat, coords.lon] : null}
          onMarkerDrag={(lat, lon) => aplicarCoordenadas(lat, lon, coords?.accuracy ?? 12)}
        />
        <p className="cuerpo-chico text-[var(--tinta-suave)] mt-2">
          Arrastra el marcador en el mapa si necesitas ajustar el punto bajo los árboles.
        </p>
      </div>

      {/* Paso 2: Toma la foto y envía el reporte */}
      <form
        onSubmit={handleSubmit}
        className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[12px] p-4 sm:p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--borde)]">
          <h2 className="titulo-2 text-[var(--tinta)] flex items-center gap-2">
            <Camera className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            2. Toma la foto y envía el reporte
          </h2>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="etiqueta text-[var(--tinta)] uppercase">Qué ves en el manglar</span>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            required
            className="min-h-[48px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-3 text-[var(--tinta)]"
          >
            <option value="Tala">Tala</option>
            <option value="Agua sucia">Agua sucia</option>
            <option value="Quema">Quema</option>
            <option value="Taponamiento de caño">Taponamiento de caño</option>
            <option value="Basura">Basura</option>
            <option value="Relleno">Relleno (afectación de cobertura)</option>
            <option value="Monitoreo positivo">Avistamiento o monitoreo positivo</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="etiqueta text-[var(--tinta)] uppercase">Quién reporta (Guardián)</span>
          <select
            value={perfil}
            onChange={(e) => setPerfil(e.target.value)}
            required
            className="min-h-[48px] bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] px-3 text-[var(--tinta)]"
          >
            <option value="Pescador / Comunidad local">Pescador / Comunidad local</option>
            <option value="Colegio / Proyecto PRAE">Colegio / Proyecto PRAE</option>
            <option value="Visitante / Turista">Visitante / Turista</option>
            <option value="Guardián validador">Guardián validador</option>
            <option value="Funcionario C.R.A.">Funcionario C.R.A.</option>
          </select>
        </label>

        <div className="flex items-center justify-between flex-wrap gap-2 bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] px-3 py-2.5">
          <span className="inline-flex items-center gap-1.5 cuerpo-chico font-bold text-[var(--tinta)]">
            <Award className="w-5 h-5 text-[var(--acento)]" strokeWidth={2} />
            Reportes: {totalReportes}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {insignias.map((ins) => (
              <span
                key={ins}
                className="etiqueta px-3 py-1 rounded-full bg-[var(--sol-caribe)]/25 text-[var(--tinta)] border border-[var(--sol-caribe)]"
              >
                {ins}
              </span>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="etiqueta text-[var(--tinta)] uppercase">Cuéntanos qué ocurre</span>
          <textarea
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            rows={3}
            required
            placeholder="Describe brevemente lo que ves en el sitio..."
            className="bg-[var(--superficie)] border border-[var(--borde)] rounded-[6px] p-3 text-[var(--tinta)]"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="etiqueta text-[var(--tinta)] uppercase inline-flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[var(--acento)]" strokeWidth={2} />
            Toma la foto
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFoto}
            className="cuerpo-chico text-[var(--tinta-suave)]"
          />
        </label>

        {fotoDataUrl && (
          <div className="relative bg-[var(--fondo)] border border-[var(--borde)] rounded-[12px] p-2.5">
            <img
              src={fotoDataUrl}
              alt="Foto tomada en el manglar"
              className="w-full max-h-48 object-cover rounded-[6px]"
            />
            <img
              src="/hackaton/brand/logos/vigia-simbolo-blanco.svg"
              alt=""
              className="w-7 h-7 absolute top-4 right-4 opacity-85"
            />
            <p className="cuerpo-chico font-bold text-[var(--tinta)] mt-2">
              Puntaje preliminar: {iaScore}/100 · {iaDetalle}
            </p>
          </div>
        )}

        <button
          type="submit"
          className="min-h-[48px] w-full inline-flex items-center justify-center gap-2 bg-[var(--acento)] hover:opacity-95 text-[var(--sobre-acento)] font-bold text-base px-4 rounded-[12px] transition cursor-pointer"
        >
          <Save className="w-5 h-5" strokeWidth={2} />
          Envía el reporte
        </button>

        {feedback && (
          <div className="flex items-center gap-2 bg-[var(--prioridad-baja-fondo)] border border-[var(--borde)] text-[var(--prioridad-baja)] rounded-[12px] p-3 cuerpo-chico font-bold">
            <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={2} />
            <span>{feedback}</span>
          </div>
        )}
      </form>
    </div>
  );
}
