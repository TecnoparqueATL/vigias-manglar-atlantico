'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  Anchor,
  Award,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Film,
  Image as ImageIcon,
  Leaf,
  LocateFixed,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Navigation,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { extraerMetadatosExif } from '@/lib/exif';
import { evaluarUbicacionOffline, formatCoordBrand } from '@/lib/geo';
import { actualizarEstadoReporteLocal, guardarReporteLocal } from '@/lib/indexeddb';
import { PUNTOS_REFERENCIA_PESQUEROS, PuntoReferenciaPesquero } from '@/lib/pescadores';
import type { EvaluacionEspacial, ReporteCiudadano, SectorResumen } from '@/lib/types';

const MapaManglar = dynamic(() => import('./MapaManglar'), {
  ssr: false,
  loading: () => (
    <div className="h-56 w-full rounded-[14px] border border-[var(--borde)] bg-[var(--fondo)] grid place-items-center text-sm text-[var(--tinta-suave)]">
      Cargando visor de manglar...
    </div>
  ),
});

interface FormularioReporteProps {
  sectores: SectorResumen[];
  manglarGeo?: GeoJSON.GeoJsonObject | null;
  riesgoGeo?: GeoJSON.GeoJsonObject | null;
  prioridadesGeo?: GeoJSON.GeoJsonObject | null;
  totalReportes?: number;
  reportes?: ReporteCiudadano[];
  reglasCra?: unknown;
  onSaved?: (reporte: ReporteCiudadano) => Promise<void> | void;
  onReporteCreado?: () => Promise<void> | void;
  onReporteGuardado?: () => Promise<void> | void;
  onNotify?: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

const CATEGORIAS_RAPIDAS = [
  { id: 'Tala de mangle', label: 'Tala de mangle', keywords: ['tala', 'talar', 'talaron', 'motosierra', 'hacha', 'madera', 'tronco', 'desmonte', 'cortaron'] },
  { id: 'Mortandad de fauna / peces', label: 'Mortandad de peces', keywords: ['peces', 'pescado', 'peje', 'muertos', 'mortandad', 'aves', 'fauna', 'cangrejo', 'flotando'] },
  { id: 'Relleno o escombros', label: 'Relleno o escombros', keywords: ['relleno', 'escombro', 'escombros', 'cemento', 'tierra', 'volqueta', 'invasion', 'rellenando'] },
  { id: 'Contaminación hídrica / vertimiento', label: 'Contaminación de agua', keywords: ['petroleo', 'aceite', 'gasolina', 'combustible', 'quimico', 'quimicos', 'vertimiento', 'espuma', 'agua sucia', 'olor'] },
  { id: 'Basura / Residuos sólidos', label: 'Basura / Residuos', keywords: ['basura', 'plastico', 'botellas', 'bolsas', 'desechos', 'residuos', 'botadero', 'tiradero'] },
  { id: 'Quema / Conato de incendio', label: 'Quema o incendio', keywords: ['quema', 'fuego', 'humo', 'ceniza', 'incendio', 'quemaron', 'llamas'] },
  { id: 'Taponamiento de caño', label: 'Caño taponado', keywords: ['taponado', 'bloqueado', 'trancado', 'sedimento', 'cano', 'canal', 'canalete', 'seco'] },
  { id: 'Avistamiento positivo / recuperación', label: 'Avistamiento positivo', keywords: ['positivo', 'recuperacion', 'plantulas', 'nido', 'floracion', 'aves migratorias', 'sano', 'reforestacion'] },
];

function extraerCategoriaDeTexto(texto: string): string | null {
  const t = texto.toLowerCase();
  for (const cat of CATEGORIAS_RAPIDAS) {
    for (const kw of cat.keywords) {
      if (t.includes(kw)) {
        return cat.id;
      }
    }
  }
  return null;
}

function compressImage(file: File, maxW: number, quality: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas no disponible'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(ev.target?.result);
    };
    reader.onerror = reject;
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
  prioridadesGeo = null,
  totalReportes = 0,
  reportes = [],
  onSaved,
  onReporteCreado,
  onReporteGuardado,
  onNotify = () => {},
}: FormularioReporteProps) {
  // Coordenadas y Evaluación GPS
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy: number } | null>(null);
  const [evalEsp, setEvalEsp] = useState<EvaluacionEspacial | null>(null);
  const [gpsStatus, setGpsStatus] = useState('Obteniendo GPS...');
  const [buscandoGps, setBuscandoGps] = useState(false);
  const [mostrarMapa, setMostrarMapa] = useState(false);
  const [origenUbicacion, setOrigenUbicacion] = useState<'gps' | 'foto'>('gps');
  const [fotoExifData, setFotoExifData] = useState<{
    lat: number;
    lon: number;
    altitud?: number;
    fechaCaptura?: string;
  } | null>(null);

  // Formulario y Clasificación
  const [tipo, setTipo] = useState('Tala de mangle');
  const [tipoAutoDetectado, setTipoAutoDetectado] = useState<string | null>(null);
  const [clasificandoIA, setClasificandoIA] = useState(false);
  const [explicacionIA, setExplicacionIA] = useState<string | null>(null);
  const [modeloUsadoIA, setModeloUsadoIA] = useState<string | null>(null);
  const [perfil, setPerfil] = useState('Pescador / Comunidad local');
  const [descripcion, setDescripcion] = useState('');

  // Modalidad: Móvil GPS vs Pescador 2G / Caseta Comunitaria
  const [canalReporte, setCanalReporte] = useState<'movil' | 'pescador_2g'>('movil');
  const [puntoPesqueroId, setPuntoPesqueroId] = useState<string>('tajamar_bocas_ceniza');
  const [nombrePescador, setNombrePescador] = useState('');
  const [telefonoPescador, setTelefonoPescador] = useState('');
  const [simulandoSms, setSimulandoSms] = useState(false);
  const [smsModalRespuesta, setSmsModalRespuesta] = useState<{
    codigo: string;
    mensaje: string;
    sector: string;
  } | null>(null);

  // Selección de Punto de Referencia Pesquero (Toponimia Tradicional de Manglares)
  const handleSeleccionarPuntoPesquero = (id: string) => {
    setPuntoPesqueroId(id);
    const p = PUNTOS_REFERENCIA_PESQUEROS.find((item) => item.id === id);
    if (p) {
      aplicarCoordenadas(p.lat, p.lon, 25, 'gps');
      onNotify(`Ubicado en punto pesquero: ${p.nombre}`, 'ok');
    }
  };

  // Radicación asistida vía Canal SMS 2G / Celular Básico
  const handleEnviarSmsSimulado = async () => {
    if (!descripcion || descripcion.trim().length < 4) {
      onNotify('Por favor dicta o escribe la novedad observada por el pescador.', 'warn');
      return;
    }
    setSimulandoSms(true);
    try {
      const p =
        PUNTOS_REFERENCIA_PESQUEROS.find((item) => item.id === puntoPesqueroId) ||
        PUNTOS_REFERENCIA_PESQUEROS[0];
      const res = await fetch('/hackaton/api/sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          telefono: telefonoPescador || '+57 300 000 0000',
          remitente: nombrePescador || 'Pescador Artesanal',
          texto: descripcion,
          punto_id: p.id,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          setSmsModalRespuesta({
            codigo: data.expediente_codigo,
            mensaje: data.mensaje_sms_respuesta,
            sector: data.sector,
          });
          onNotify(`Denuncia radicada vía SMS 2G: ${data.expediente_codigo}`, 'ok');
          setDescripcion('');
          if (onReporteCreado) await onReporteCreado();
          if (onSaved) {
            const fakeRep: ReporteCiudadano = {
              local_id: `sms-${data.reporte_id}`,
              remote_id: String(data.reporte_id),
              created_at: new Date().toISOString(),
              tipo: data.categoria_detectada,
              perfil: 'Pescador artesanal (Línea SMS 2G / Celular básico)',
              descripcion: `[Canal SMS 2G] ${descripcion}`,
              lat: data.coordenadas.lat,
              lon: data.coordenadas.lon,
              accuracy: 35,
              sector: data.sector,
              prioridad: data.prioridad,
              dentro_manglar: true,
              confiabilidad_gps: 'ALTA',
              foto_data_url: null,
              foto_hash: null,
              ia_confidence_score: 90,
              ia_detalle: 'Radicado vía SMS 2G / Caseta de pescadores',
              estado_cra: 'recibido',
              sync_status: 'sincronizado',
            };
            await onSaved(fakeRep);
          }
        }
      }
    } catch {
      onNotify('Error al procesar la denuncia SMS.', 'err');
    } finally {
      setSimulandoSms(false);
    }
  };

  // Grabación / Dictado por Voz (Web Speech API)
  const [grabandoVoz, setGrabandoVoz] = useState(false);
  const [soportaVoz, setSoportaVoz] = useState(false);
  const recognitionRef = useRef<unknown>(null);

  // Modo Multimedia: 'fotos' (hasta 5) | 'video' (máx 10s)
  const [modoMedia, setModoMedia] = useState<'fotos' | 'video'>('fotos');
  const [fotos, setFotos] = useState<string[]>([]);
  const [videoDataUrl, setVideoDataUrl] = useState<string | null>(null);
  const [videoDuracion, setVideoDuracion] = useState<number | null>(null);
  const [errorVideo, setErrorVideo] = useState<string | null>(null);

  // Estados de Envío y Diagnóstico
  const [enviando, setEnviando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Inicialización de Speech Recognition (Voz a Texto)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition;

      if (SpeechRecognition) {
        setSoportaVoz(true);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const recog = new (SpeechRecognition as any)();
        recog.continuous = true;
        recog.interimResults = true;
        recog.lang = 'es-CO';

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recog.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript + ' ';
          }
          const limpio = transcript.trim();
          setDescripcion(limpio);

          // Auto-extracción de categoría a partir de la voz
          const detectada = extraerCategoriaDeTexto(limpio);
          if (detectada) {
            setTipo(detectada);
            setTipoAutoDetectado(detectada);
          }
        };

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        recog.onerror = () => {
          setGrabandoVoz(false);
        };

        recog.onend = () => {
          setGrabandoVoz(false);
          const txt = (document.getElementById('reporte-descripcion') as HTMLTextAreaElement)?.value;
          if (txt && txt.trim().length >= 4) {
            clasificarVozConIA(txt);
          }
        };

        recognitionRef.current = recog;
      }
    }
  }, []);

  const clasificarVozConIA = async (texto: string) => {
    if (!texto || texto.trim().length < 4) return;
    setClasificandoIA(true);
    try {
      const res = await fetch('/hackaton/api/ia/clasificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texto }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.categoria) {
          setTipo(data.categoria);
          setTipoAutoDetectado(data.categoria);
          setExplicacionIA(data.resumen_ia || null);
          setModeloUsadoIA(data.modelo || 'DeepSeek AI');
          if (data.prioridad && evalEsp) {
            setEvalEsp((prev) => (prev ? { ...prev, prioridad: data.prioridad } : null));
          }
          onNotify(`IA clasificó: ${data.categoria}`, 'ok');
        }
      }
    } catch {
      // Fallback ya operó
    } finally {
      setClasificandoIA(false);
    }
  };

  const toggleGrabacionVoz = () => {
    if (!recognitionRef.current) {
      onNotify('El reconocimiento de voz no está soportado en este navegador.', 'warn');
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recog = recognitionRef.current as any;
    if (grabandoVoz) {
      recog.stop();
      setGrabandoVoz(false);
      onNotify('Grabación finalizada. Consultando IA DeepSeek...', 'ok');
      if (descripcion && descripcion.trim().length >= 4) {
        clasificarVozConIA(descripcion);
      }
    } else {
      try {
        recog.start();
        setGrabandoVoz(true);
        onNotify('Escuchando... describe lo que ves con tus propias palabras.', 'ok');
      } catch {
        setGrabandoVoz(false);
      }
    }
  };

  // Coordenadas
  const aplicarCoordenadas = (
    lat: number,
    lon: number,
    accuracy: number,
    origen: 'gps' | 'foto' = 'gps',
    fechaFoto?: string
  ) => {
    const next = {
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      accuracy: Math.round(accuracy || (origen === 'foto' ? 10 : 15)),
    };
    setCoords(next);
    setOrigenUbicacion(origen);
    const res = evaluarUbicacionOffline({
      lat: next.lat,
      lon: next.lon,
      accuracy: next.accuracy,
      sectores: sectores || [],
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      manglarGeojson: manglarGeo as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      riesgoGeojson: riesgoGeo as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      prioridadesGeojson: prioridadesGeo as any,
    });
    setEvalEsp(res);
    if (origen === 'foto') {
      setGpsStatus(`Foto previa: ${res.sector}${fechaFoto ? ` · Captura: ${fechaFoto}` : ''}`);
    } else {
      setGpsStatus(`GPS Celular: ${res.sector} (±${next.accuracy}m)`);
    }
  };

  // Re-evaluar ubicación al cargar polígonos de prioridades de conservación C.R.A.
  useEffect(() => {
    if (coords && prioridadesGeo) {
      const res = evaluarUbicacionOffline({
        lat: coords.lat,
        lon: coords.lon,
        accuracy: coords.accuracy,
        sectores: sectores || [],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        manglarGeojson: manglarGeo as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        riesgoGeojson: riesgoGeo as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        prioridadesGeojson: prioridadesGeo as any,
      });
      setEvalEsp(res);
    }
  }, [prioridadesGeo]);

  const capturarGps = () => {
    setOrigenUbicacion('gps');
    setFotoExifData(null);
    if (!navigator.geolocation) {
      aplicarCoordenadas(11.0375, -74.864, 25, 'gps');
      return;
    }
    setBuscandoGps(true);
    setGpsStatus('Buscando satélites GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        aplicarCoordenadas(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, 'gps');
        setBuscandoGps(false);
      },
      () => {
        // Fallback Mallorquín
        aplicarCoordenadas(11.0375, -74.864, 30, 'gps');
        setBuscandoGps(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  };

  // Autocaptura de GPS al montar para que el usuario no tenga que presionar nada si va en marcha
  useEffect(() => {
    capturarGps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Manejo de Fotos (hasta 5 fotos)
  const handleFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const restantes = 5 - fotos.length;
    if (restantes <= 0) {
      onNotify('Has alcanzado el límite máximo de 5 fotos para este reporte.', 'warn');
      return;
    }

    const aProcesar = Array.from(files).slice(0, restantes);
    try {
      const nuevas: string[] = [];
      let exifEncontrado = false;

      for (const f of aProcesar) {
        // Intentar extraer metadatos EXIF si es una foto tomada previamente
        if (!exifEncontrado) {
          const meta = await extraerMetadatosExif(f);
          if (meta && meta.tieneUbicacion && meta.latitud !== undefined && meta.longitud !== undefined) {
            exifEncontrado = true;
            setFotoExifData({
              lat: meta.latitud,
              lon: meta.longitud,
              altitud: meta.altitud,
              fechaCaptura: meta.fechaCaptura,
            });
            aplicarCoordenadas(meta.latitud, meta.longitud, 10, 'foto', meta.fechaCaptura);
            onNotify(
              `Ubicación detectada en la foto previa: [${meta.latitud}, ${meta.longitud}]. Reporte posicionado en el sitio exacto de la foto.`,
              'ok'
            );
          }
        }

        const compressed = await compressImage(f, 1280, 0.78);
        nuevas.push(compressed);
      }
      setFotos((prev) => [...prev, ...nuevas]);
      onNotify(`Se agregaron ${nuevas.length} foto(s). Total: ${fotos.length + nuevas.length}/5`, 'ok');
    } catch {
      onNotify('Error al procesar las fotografías.', 'err');
    }
  };

  const eliminarFoto = (index: number) => {
    setFotos((prev) => {
      const actualizadas = prev.filter((_, i) => i !== index);
      if (actualizadas.length === 0 && origenUbicacion === 'foto') {
        capturarGps();
      }
      return actualizadas;
    });
  };

  // Manejo de Video (máximo 10 segundos)
  const handleVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorVideo(null);
    const file = e.target.files?.[0];
    if (!file) return;

    // Crear elemento de video temporal para verificar la duración
    const videoElement = document.createElement('video');
    videoElement.preload = 'metadata';
    const objectUrl = URL.createObjectURL(file);

    videoElement.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl);
      const duracion = videoElement.duration;
      setVideoDuracion(Math.round(duracion));

      // Validación estricta: Máximo 10 segundos (tolerancia hasta 10.5s)
      if (duracion > 10.5) {
        setErrorVideo(
          `El video dura ${Math.round(duracion)} segundos. La C.R.A. requiere videos cortos de máximo 10 segundos para optimizar el ancho de banda en campo.`
        );
        setVideoDataUrl(null);
        onNotify('Video rechazado: supera el límite de 10 segundos.', 'warn');
        return;
      }

      // Convertir a DataURL para almacenamiento offline en IndexedDB
      const reader = new FileReader();
      reader.onload = (ev) => {
        setVideoDataUrl(String(ev.target?.result));
        onNotify(`Video de ${Math.round(duracion)}s aceptado correctamente.`, 'ok');
      };
      reader.readAsDataURL(file);
    };

    videoElement.onerror = () => {
      setErrorVideo('No fue posible leer el archivo de video.');
    };

    videoElement.src = objectUrl;
  };

  const eliminarVideo = () => {
    setVideoDataUrl(null);
    setVideoDuracion(null);
    setErrorVideo(null);
  };

  // Envío del Reporte
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setFeedback(null);

    try {
      const activeCoords = coords || { lat: 11.0375, lon: -74.864, accuracy: 25 };
      const activeEval =
        evalEsp ||
        evaluarUbicacionOffline({
          lat: activeCoords.lat,
          lon: activeCoords.lon,
          accuracy: activeCoords.accuracy,
          sectores: sectores || [],
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          manglarGeojson: manglarGeo as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          riesgoGeojson: riesgoGeo as any,
        });

      const fotoPrincipal = fotos[0] || null;
      const fotoHash = fotoPrincipal ? simpleHash(fotoPrincipal) : null;

      const perfilFinal =
        canalReporte === 'pescador_2g'
          ? 'Pescador artesanal (SMS 2G)'
          : perfil;

      const descFinal =
        canalReporte === 'pescador_2g' && (nombrePescador || telefonoPescador)
          ? `[Pescador: ${nombrePescador || 'Anónimo'} · Cel 2G: ${telefonoPescador || 'N/D'}] ${
              descripcion || (tipoAutoDetectado ? `Reporte de ${tipoAutoDetectado}` : 'Novedad en manglar')
            }`
          : descripcion || (tipoAutoDetectado ? `Reporte rápido de ${tipoAutoDetectado}` : 'Reporte sin detalle');

      const reporte: ReporteCiudadano = {
        local_id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        created_at: new Date().toISOString(),
        tipo,
        perfil: perfilFinal,
        descripcion: descFinal,
        lat: activeCoords.lat,
        lon: activeCoords.lon,
        accuracy: canalReporte === 'pescador_2g' ? 35 : activeCoords.accuracy,
        sector: activeEval.sector,
        prioridad: activeEval.prioridad || 'MEDIA',
        dentro_manglar: activeEval.dentro_manglar,
        confiabilidad_gps: activeEval.confiabilidad_gps,
        foto_data_url: fotoPrincipal,
        fotos: fotos.length > 0 ? fotos : undefined,
        video_data_url: videoDataUrl || undefined,
        audio_transcript: descripcion || undefined,
        foto_hash: fotoHash,
        ia_confidence_score: canalReporte === 'pescador_2g' ? 92 : 88,
        ia_detalle:
          canalReporte === 'pescador_2g'
            ? 'Radicado vía Canal Pescadores 2G / Caseta de desembarque'
            : tipoAutoDetectado
            ? `Clasificado por voz (${tipoAutoDetectado})`
            : origenUbicacion === 'foto'
            ? 'Georreferenciado con metadatos EXIF de foto previa'
            : 'Inspección de campo verificada',
        estado_cra: 'recibido',
        sync_status: 'pendiente',
      };

      await guardarReporteLocal(reporte);

      // Intentar sincronizar en vivo si hay red
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        try {
          const res = await fetch('/hackaton/api/reportes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_uuid: reporte.local_id,
              radicado_local: reporte.local_id,
              fecha_hora_local: reporte.created_at,
              creado_offline_at: reporte.created_at,
              latitud: reporte.lat,
              longitud: reporte.lon,
              precision_gps: reporte.accuracy,
              categoria: reporte.tipo,
              tipo: reporte.tipo,
              descripcion: reporte.descripcion,
              foto_base64_o_path: reporte.foto_data_url || (reporte.fotos && reporte.fotos[0]) || null,
              fotos: reporte.fotos,
              video_data_url: reporte.video_data_url,
              audio_transcript: reporte.audio_transcript,
              perfil_actor: reporte.perfil,
              perfil_usuario: { tipo: reporte.perfil },
            }),
          });
          if (res.ok) {
            const resData = await res.json().catch(() => null);
            const remoteId = resData?.reporte?.id || resData?.id;
            await actualizarEstadoReporteLocal(reporte.local_id, {
              sync_status: 'sincronizado',
              remote_id: remoteId ? String(remoteId) : undefined,
            });
            reporte.sync_status = 'sincronizado';
            if (remoteId) reporte.remote_id = String(remoteId);
          }
        } catch {
          // Queda en IndexedDB para sincronización posterior
        }
      }

      if (onSaved) await onSaved(reporte);
      if (onReporteCreado) await onReporteCreado();
      if (onReporteGuardado) await onReporteGuardado();

      // Limpiar formulario para el siguiente reporte
      setDescripcion('');
      setFotos([]);
      setVideoDataUrl(null);
      setVideoDuracion(null);
      setTipoAutoDetectado(null);
      setFotoExifData(null);
      setOrigenUbicacion('gps');

      const msg = reporte.sync_status === 'sincronizado'
        ? '¡Reporte enviado exitosamente a la C.R.A.!'
        : 'Reporte guardado en tu dispositivo. Se transmitirá al recuperar señal.';
      setFeedback(msg);
      onNotify(msg, 'ok');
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
      {/* SELECTOR DE MODALIDAD: SMARTPHONE vs PESCADOR 2G / CASETA COMUNITARIA */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[var(--acento)] flex items-center justify-center shrink-0">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <strong className="text-sm font-black text-slate-900 block">
                Canal de Inclusión Tecnológica:
              </strong>
              <span className="text-xs text-slate-500">
                Selecciona según el tipo de dispositivo de quien realiza la denuncia
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setCanalReporte('movil')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                canalReporte === 'movil'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Smartphones</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCanalReporte('pescador_2g');
                handleSeleccionarPuntoPesquero(puntoPesqueroId);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                canalReporte === 'pescador_2g'
                  ? 'bg-[var(--acento)] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Pescadores 2G / Caseta</span>
            </button>
          </div>
        </div>

        {/* MODO PESCADOR 2G / CASETA DE DESEMBARQUE */}
        {canalReporte === 'pescador_2g' && (
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-3.5 text-xs animate-fadeIn">
            <div className="flex items-start gap-2.5">
              <Anchor className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
              <div>
                <strong className="text-emerald-950 font-bold block text-xs">
                  Canal Asistido para Pescadores de Bajos Recursos (Sin Celular Moderno ni Cámara)
                </strong>
                <p className="text-emerald-800 text-[11px] mt-0.5">
                  Diseñado para teléfonos 2G ('flechas'), denuncias verbales en casetas de desembarque pesquero o SMS tradicional. Ubica el reporte mediante la toponimia tradicional de manglares sin requerir GPS ni fotos.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-emerald-200/60">
              {/* Punto de Referencia Pesquero */}
              <div className="sm:col-span-1">
                <label className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider block mb-1">
                  Punto de Referencia Pesquero:
                </label>
                <select
                  value={puntoPesqueroId}
                  onChange={(e) => handleSeleccionarPuntoPesquero(e.target.value)}
                  className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 font-medium focus:outline-none"
                >
                  {PUNTOS_REFERENCIA_PESQUEROS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.sector_nombre.split('–')[0].trim()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Nombre del Pescador / Canoa */}
              <div>
                <label className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider block mb-1">
                  Nombre del Pescador o Canoa:
                </label>
                <input
                  type="text"
                  value={nombrePescador}
                  onChange={(e) => setNombrePescador(e.target.value)}
                  placeholder="Ej. Don Pedro / Canoa La Fe"
                  className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>

              {/* Celular 2G del Pescador */}
              <div>
                <label className="text-[10px] font-bold text-emerald-900 uppercase tracking-wider block mb-1">
                  Celular 2G ('Flecha') para SMS:
                </label>
                <input
                  type="tel"
                  value={telefonoPescador}
                  onChange={(e) => setTelefonoPescador(e.target.value)}
                  placeholder="Ej. 301 234 5678"
                  className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Botón de prueba / simulación de SMS 2G */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-emerald-200/60">
              <span className="text-[11px] text-emerald-800">
                Puedes dictar o escribir la denuncia abajo y probar el canal SMS 2G oficial.
              </span>
              <button
                type="button"
                onClick={handleEnviarSmsSimulado}
                disabled={simulandoSms}
                className="w-full sm:w-auto min-h-[38px] px-4 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{simulandoSms ? 'Transmitiendo SMS...' : 'Simular Envío vía SMS 2G'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SECCIÓN 1: DICTADO POR VOZ Y EXTRACCIÓN AUTOMÁTICA (ERGONOMÍA CONDUCCIÓN / MANOS OCUPADAS) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-[var(--acento)]" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              1. ¿Qué observas? (Dicta por Voz o Escribe)
            </h2>
          </div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
            Manos Libres
          </span>
        </div>

        {/* Botón Gigante de Grabación de Voz */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={toggleGrabacionVoz}
            className={`w-full min-h-[64px] sm:min-h-[72px] rounded-2xl px-5 py-3 flex items-center justify-center gap-3 text-base sm:text-lg font-black transition shadow-md cursor-pointer ${
              grabandoVoz
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse ring-4 ring-red-200'
                : 'bg-[var(--acento)] hover:bg-emerald-800 text-white'
            }`}
          >
            {grabandoVoz ? (
              <>
                <MicOff className="w-7 h-7 animate-bounce shrink-0" />
                <span className="text-left">
                  <span className="block text-xs font-normal opacity-90 uppercase tracking-wider">
                    Grabando tu voz en vivo...
                  </span>
                  <span>Toca para detener y procesar</span>
                </span>
              </>
            ) : (
              <>
                <Mic className="w-7 h-7 shrink-0" />
                <span className="text-left">
                  <span className="block text-xs font-normal opacity-90 uppercase tracking-wider">
                    {soportaVoz ? 'Modo Manos Ocupadas / Conduciendo' : 'Micrófono'}
                  </span>
                  <span>Toca para describir con voz lo que ves</span>
                </span>
              </>
            )}
          </button>

          {/* Campo de Texto con Transcripción en Vivo */}
          <div className="relative">
            <textarea
              id="reporte-descripcion"
              rows={2}
              value={descripcion}
              onBlur={(e) => {
                if (e.target.value.trim().length >= 4) {
                  clasificarVozConIA(e.target.value);
                }
              }}
              onChange={(e) => {
                setDescripcion(e.target.value);
                const detectada = extraerCategoriaDeTexto(e.target.value);
                if (detectada) {
                  setTipo(detectada);
                  setTipoAutoDetectado(detectada);
                }
              }}
              placeholder="Ej: 'Veo tala de mangle rojo y quema cerca al caño Chiquito' (se transcribe automáticamente al hablar)"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--acento)]"
            />
          </div>

          {/* Estado de Análisis IA en Tiempo Real */}
          {clasificandoIA && (
            <div className="flex items-center gap-2 bg-cyan-50 border border-cyan-200 text-cyan-900 p-3 rounded-2xl text-xs font-bold animate-pulse">
              <Sparkles className="w-4 h-4 text-cyan-700 animate-spin shrink-0" />
              <span>Inteligencia Artificial analizando relato por voz para clasificar la amenaza...</span>
            </div>
          )}

          {/* Insignia de Clasificación por IA */}
          {tipoAutoDetectado && !clasificandoIA && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 p-3.5 rounded-2xl text-xs space-y-1.5 animate-fadeIn">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <span className="font-bold flex items-center gap-1.5 text-emerald-900 text-xs sm:text-sm">
                  <Sparkles className="w-4 h-4 text-[var(--acento)] shrink-0" />
                  Clasificado por IA ({modeloUsadoIA || 'DeepSeek AI'}):
                </span>
                <span className="bg-emerald-200 text-emerald-950 px-2.5 py-0.5 rounded-full font-black text-xs">
                  {tipoAutoDetectado}
                </span>
              </div>
              {explicacionIA && (
                <p className="text-emerald-800 text-xs font-medium italic">
                  "{explicacionIA}"
                </p>
              )}
            </div>
          )}
        </div>

        {/* Selección Rápida Manual de Categoría (Chips Grandes de 1 Toque) */}
        <div>
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
            O selecciona la categoría directamente:
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CATEGORIAS_RAPIDAS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setTipo(c.id);
                  setTipoAutoDetectado(null);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs font-bold border transition text-left flex items-center justify-between cursor-pointer ${
                  tipo === c.id
                    ? 'bg-emerald-800 text-white border-emerald-900 shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span className="truncate">{c.label}</span>
                {tipo === c.id && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* SECCIÓN 2: EVIDENCIA MULTIMEDIA (HASTA 5 FOTOS O VIDEO DE 10 SEGUNDOS) */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-[var(--acento)]" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              2. Evidencia Multimedia
            </h2>
          </div>

        {canalReporte === 'pescador_2g' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-950 flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Modalidad Pescador 2G activa:</strong> Las fotos y videos son totalmente opcionales. El reporte se procesa válidamente con el testimonio oral o escrito y el punto de referencia pesquero.
            </span>
          </div>
        )}
          <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setModoMedia('fotos')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition min-h-[38px] cursor-pointer ${
                modoMedia === 'fotos'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Fotos (hasta 5)</span>
            </button>
            <button
              type="button"
              onClick={() => setModoMedia('video')}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition min-h-[38px] cursor-pointer ${
                modoMedia === 'video'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video (máx 10s)</span>
            </button>
          </div>
        </div>

        {/* SUB-MODO A: HASTA 5 FOTOGRAFÍAS */}
        {modoMedia === 'fotos' && (
          <div className="space-y-3">
            {/* Botones táctiles grandes para tomar / agregar fotos */}
            {fotos.length < 5 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Opción 1: Cámara en vivo (GPS celular actual) */}
                <label className="flex items-center gap-3 p-4 border-2 border-emerald-500 bg-emerald-50/60 hover:bg-emerald-100/70 rounded-2xl cursor-pointer transition min-h-[76px] shadow-xs group">
                  <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                    <Camera className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm font-bold text-slate-900 block truncate">
                      Tomar foto en vivo
                    </strong>
                    <span className="text-xs text-emerald-800 block">
                      Cámara activa · Ubicación GPS celular
                    </span>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFotos}
                    className="hidden"
                  />
                </label>

                {/* Opción 2: Foto de Galería (Extrae GPS de la foto si fue tomada antes) */}
                <label className="flex items-center gap-3 p-4 border-2 border-teal-500 bg-teal-50/60 hover:bg-teal-100/70 rounded-2xl cursor-pointer transition min-h-[76px] shadow-xs group">
                  <div className="w-12 h-12 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <strong className="text-sm font-bold text-slate-900 block truncate">
                      Elegir de Galería
                    </strong>
                    <span className="text-xs text-teal-800 block">
                      Foto previa · Extrae GPS del sitio
                    </span>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFotos}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {/* Aviso informativo cuando se extrajo la ubicación de una foto previa */}
            {origenUbicacion === 'foto' && fotoExifData && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-amber-50 border-2 border-amber-300 rounded-2xl text-xs text-amber-950 shadow-xs">
                <div className="flex items-start gap-2.5">
                  <Compass className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold text-amber-950 block text-xs sm:text-sm">
                      Ubicación extraída de la foto previa
                    </strong>
                    <span className="text-amber-800 block text-[11px] sm:text-xs">
                      Coordenadas: {fotoExifData.lat}, {fotoExifData.lon}
                      {fotoExifData.fechaCaptura ? ` · Tomada: ${fotoExifData.fechaCaptura}` : ''}
                      {fotoExifData.altitud ? ` · Altitud: ${fotoExifData.altitud}m` : ''}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={capturarGps}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-400 rounded-xl font-bold text-xs transition cursor-pointer shrink-0 shadow-xs"
                >
                  <Navigation className="w-3.5 h-3.5 text-amber-700" />
                  <span>Usar GPS celular en vivo</span>
                </button>
              </div>
            )}

            {/* Galería de Miniaturas de Fotos con Botón de Eliminar */}
            {fotos.length > 0 && (
              <div>
                <span className="text-xs font-bold text-slate-600 block mb-2">
                  Fotografías listas para envío ({fotos.length} de 5):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {fotos.map((f, idx) => (
                    <div
                      key={idx}
                      className="relative rounded-xl overflow-hidden border border-slate-200 aspect-square group shadow-xs bg-slate-900"
                    >
                      <img src={f} alt={`Evidencia ${idx + 1}`} className="w-full h-full object-cover" />
                      <div className="absolute top-1.5 left-1.5 bg-black/60 text-white text-[10px] font-mono font-bold px-1.5 py-0.5 rounded">
                        #{idx + 1}
                      </div>
                      <button
                        type="button"
                        onClick={() => eliminarFoto(idx)}
                        className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow cursor-pointer transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* SUB-MODO B: VIDEO CORTO DE MÁXIMO 10 SEGUNDOS */}
        {modoMedia === 'video' && (
          <div className="space-y-3">
            {!videoDataUrl ? (
              <label className="flex flex-col items-center justify-center gap-2 p-5 border-2 border-dashed border-cyan-400/80 hover:border-cyan-600 bg-cyan-50/40 rounded-2xl cursor-pointer transition min-h-[96px]">
                <div className="w-12 h-12 rounded-full bg-cyan-100 text-cyan-800 flex items-center justify-center">
                  <Film className="w-6 h-6" />
                </div>
                <div className="text-center">
                  <strong className="text-sm font-bold text-slate-900 block">
                    Grabar o subir video corto (Máximo 10 segundos)
                  </strong>
                  <span className="text-xs text-slate-500">
                    La C.R.A. valida que el video no exceda los 10 segundos
                  </span>
                </div>
                <input
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={handleVideo}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="bg-slate-900 rounded-2xl p-3 text-white space-y-2">
                <div className="flex items-center justify-between text-xs pb-1 border-b border-white/10">
                  <span className="flex items-center gap-1.5 font-bold text-cyan-400">
                    <Video className="w-4 h-4" />
                    Video verificado ({videoDuracion || 10} segundos)
                  </span>
                  <button
                    type="button"
                    onClick={eliminarVideo}
                    className="text-red-400 hover:text-red-300 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cambiar video</span>
                  </button>
                </div>
                <video src={videoDataUrl} controls className="w-full max-h-56 rounded-xl bg-black" />
              </div>
            )}

            {errorVideo && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-800 p-3 rounded-xl text-xs font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{errorVideo}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECCIÓN 3: UBICACIÓN GPS Y BOTÓN GIGANTE DE ENVÍO */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-[var(--acento)]" />
            <h2 className="text-base sm:text-lg font-black text-slate-900">
              3. Ubicación y Envío Final
            </h2>
          </div>
          <button
            type="button"
            onClick={capturarGps}
            disabled={buscandoGps}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--acento)] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl transition cursor-pointer"
          >
            <LocateFixed className={`w-3.5 h-3.5 ${buscandoGps ? 'animate-spin' : ''}`} />
            <span>{buscandoGps ? 'Localizando...' : 'Recalcular GPS'}</span>
          </button>
        </div>

        {/* Resumen de Coordenadas */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs gap-2">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                Coordenada Satelital
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                  origenUbicacion === 'foto'
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                {origenUbicacion === 'foto' ? 'Metadatos Foto Previa' : 'GPS Celular en Vivo'}
              </span>
            </div>
            <span className="font-mono font-bold text-slate-900 text-sm block">
              {coords ? formatCoordBrand(coords.lat, coords.lon) : 'Capturando posición...'}
            </span>
            <span className="text-[11px] text-slate-500 block">
              {evalEsp ? `${evalEsp.sector} · ±${coords?.accuracy || 15}m` : gpsStatus}
            </span>
          </div>

          {evalEsp && (
            <span
              className={`text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wider self-start sm:self-auto ${
                evalEsp.prioridad === 'ALTA'
                  ? 'bg-red-100 text-red-800'
                  : evalEsp.prioridad === 'MEDIA'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              Prioridad {evalEsp.prioridad}
            </span>
          )}
        </div>

        {/* Notificación oficial de Segmentación C.R.A. (Resolución 1263 / 2018) */}
        {evalEsp?.prioridad_cra && (
          <div className="bg-emerald-50 border border-emerald-200/90 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-800 shrink-0">
                <Leaf className="w-4 h-4" />
              </div>
              <div>
                <span className="block font-black text-emerald-950 text-xs">
                  Segmentación Oficial C.R.A. (Res. 1263 / 2018)
                </span>
                <span className="text-emerald-800 text-[11px]">
                  Prioridad <b>{evalEsp.prioridad_cra}</b> · Acción:{' '}
                  <b>{evalEsp.accion_conservacion || 'Preservación'}</b>
                  {evalEsp.unidad_hidrografica ? ` · ${evalEsp.unidad_hidrografica}` : ''}
                  {evalEsp.escenario_cra ? ` (${evalEsp.escenario_cra})` : ''}
                </span>
              </div>
            </div>
            <span
              className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-full uppercase tracking-wider self-start sm:self-auto shrink-0 ${
                evalEsp.prioridad_cra.toLowerCase().includes('alt')
                  ? 'bg-red-600 text-white'
                  : evalEsp.prioridad_cra.toLowerCase().includes('med')
                  ? 'bg-amber-600 text-white'
                  : 'bg-emerald-700 text-white'
              }`}
            >
              Zona C.R.A. {evalEsp.prioridad_cra}
            </span>
          </div>
        )}

        {/* Mini-mapa colapsable opcional */}
        <div>
          <button
            type="button"
            onClick={() => setMostrarMapa((prev) => !prev)}
            className="w-full min-h-[44px] inline-flex items-center justify-between text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 hover:bg-slate-100 transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[var(--acento)]" />
              {mostrarMapa ? 'Ocultar mapa auxiliar' : 'Ajustar punto exacto en el mapa (opcional)'}
            </span>
            {mostrarMapa ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {mostrarMapa && (
            <div className="mt-3">
              <MapaManglar
                mode="mini"
                manglarGeo={manglarGeo}
                prioridadesGeo={prioridadesGeo}
                markerPos={coords ? [coords.lat, coords.lon] : null}
                onMarkerDrag={(lat, lon) => aplicarCoordenadas(lat, lon, coords?.accuracy ?? 15)}
              />
            </div>
          )}
        </div>

        {/* Perfil del Guardián */}
        <div>
          <label htmlFor="perfil-select" className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
            Perfil de quien reporta:
          </label>
          <select
            id="perfil-select"
            value={perfil}
            onChange={(e) => setPerfil(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 font-medium focus:bg-white focus:outline-none"
          >
            <option value="Pescador / Comunidad local">Pescador / Comunidad local</option>
            <option value="Colegio / Proyecto PRAE">Colegio / Proyecto PRAE</option>
            <option value="Visitante / Turista">Visitante / Turista</option>
            <option value="Guardián validador">Guardián validador</option>
            <option value="Funcionario C.R.A.">Funcionario C.R.A.</option>
          </select>
        </div>

        {/* BOTÓN GIGANTE DE ENVÍO FINAL */}
        <button
          type="submit"
          disabled={enviando}
          className="w-full min-h-[60px] sm:min-h-[68px] bg-[var(--acento)] hover:bg-emerald-800 text-white font-black text-base sm:text-lg rounded-2xl flex items-center justify-center gap-3 transition shadow-lg cursor-pointer disabled:opacity-60"
        >
          <Save className="w-6 h-6" />
          <span>{enviando ? 'Transmitiendo reporte...' : 'Enviar Reporte a la C.R.A.'}</span>
        </button>

        {feedback && (
          <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-900 p-3.5 rounded-2xl text-xs sm:text-sm font-bold animate-fadeIn">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Modal de Simulación: Confirmación SMS 2G en Celular Básico */}
      {smsModalRespuesta && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 text-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-700 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-emerald-400" />
                <span className="font-bold text-sm text-emerald-400">
                  Mensaje SMS 2G de Confirmación
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSmsModalRespuesta(null)}
                className="p-1 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-800 p-4 rounded-2xl border border-slate-700 font-mono text-xs text-slate-200 space-y-2">
              <span className="text-[10px] text-emerald-400 font-bold block uppercase tracking-wider">
                SMS entrante desde línea oficial C.R.A. (85272):
              </span>
              <p className="text-white leading-relaxed">"{smsModalRespuesta.mensaje}"</p>
            </div>

            <div className="text-[11px] text-slate-400 space-y-1">
              <p>
                <strong>Radicado:</strong> {smsModalRespuesta.codigo}
              </p>
              <p>
                <strong>Sector Asignado:</strong> {smsModalRespuesta.sector}
              </p>
              <p className="text-[10px] text-slate-500">
                El pescador artesanal recibe este mensaje de texto gratuito en su teléfono 2G sin consumir datos ni saldo.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSmsModalRespuesta(null)}
              className="w-full min-h-[42px] bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs transition cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
