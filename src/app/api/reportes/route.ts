import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  countNearbyReports,
  createReporte,
  listReportes,
  saveAnalisisIA,
  updateReporteEstado,
} from '@/lib/db';
import { validarUbicacion } from '@/lib/geoespacial';
import { broadcastEvento } from '@/lib/sse';
import { corroborarConClima } from '@/lib/telemetria';
import { validarConIA } from '@/lib/validador-ia';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORIAS_VALIDAS = new Set([
  'tala',
  'tala_mangle',
  'relleno',
  'vertimiento',
  'contaminacion',
  'quema',
  'incendio',
  'taponamiento',
  'residuos',
  'basura',
  'monitoreo_positivo',
  'fauna',
  'plantulas',
  'agua',
  'otro',
]);

function normalizarCategoria(raw: unknown): string {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_');
  if (CATEGORIAS_VALIDAS.has(s)) return s;
  if (s.includes('tala') || s.includes('desmonte')) return 'tala';
  if (s.includes('relleno') || s.includes('escombro') || s.includes('invasion')) return 'relleno';
  if (s.includes('vertimiento') || s.includes('contamin')) return 'vertimiento';
  if (s.includes('quema') || s.includes('incendio')) return 'quema';
  if (s.includes('taponamiento') || s.includes('cano') || s.includes('estero')) return 'taponamiento';
  if (s.includes('residuo') || s.includes('basura')) return 'residuos';
  if (
    s.includes('positivo') ||
    s.includes('fauna') ||
    s.includes('plantula') ||
    s.includes('floracion') ||
    s.includes('ciencia')
  ) {
    return 'monitoreo_positivo';
  }
  return s || 'otro';
}

function generarRadicado(sectorId: string | null): string {
  const pref = (sectorId || 'ATL').slice(0, 3).toUpperCase();
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rnd = String(Math.floor(Math.random() * 900) + 100);
  return `RAD-${pref}-${d}-${rnd}`;
}

async function procesarUnReporte(item: Record<string, unknown>) {
  const ubi = (item.ubicacion as Record<string, unknown>) || {};
  const perfil = (item.perfil_usuario as Record<string, unknown>) || {};

  const lat = Number(ubi.latitud ?? ubi.lat ?? item.latitud ?? item.lat);
  const lon = Number(ubi.longitud ?? ubi.lon ?? ubi.lng ?? item.longitud ?? item.lon ?? item.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new Error('Coordenadas latitud/longitud inválidas');
  }

  const rawCat = item.categoria ?? item.tipo;
  if (!rawCat) {
    throw new Error('El campo categoria o tipo es obligatorio');
  }

  const categoria = normalizarCategoria(rawCat);
  const precisionRaw = ubi.precision_metros ?? ubi.accuracy ?? item.precision_gps ?? item.accuracy ?? null;
  const precision = precisionRaw != null ? Number(precisionRaw) : null;

  const fotosArray = Array.isArray(item.fotos) ? (item.fotos as string[]).filter(Boolean) : null;
  const fotoCandidate =
    item.foto_base64_o_path ||
    item.foto_base64 ||
    item.foto_data_url ||
    (fotosArray && fotosArray.length > 0 ? fotosArray[0] : null) ||
    item.foto ||
    item.foto_url ||
    null;
  const foto =
    fotoCandidate && typeof fotoCandidate === 'string' && fotoCandidate !== 'false' && fotoCandidate !== 'null'
      ? fotoCandidate
      : null;

  const videoCandidate = item.video_data_url || item.video || item.video_url || null;
  const video =
    videoCandidate && typeof videoCandidate === 'string' && videoCandidate !== 'false' && videoCandidate !== 'null'
      ? videoCandidate
      : null;

  const fotos = fotosArray && fotosArray.length > 0 ? fotosArray : foto ? [foto] : null;
  const audioTranscript = item.audio_transcript ? String(item.audio_transcript) : null;

  const fotoHash = foto ? crypto.createHash('sha256').update(foto).digest('hex') : null;
  let severidad = String(item.severidad || 'normal').toLowerCase();
  const ajusteManual = Boolean(ubi.ajuste_manual ?? item.ajuste_manual ?? false);

  const geo = validarUbicacion(lat, lon, precision, ajusteManual);
  const cercanos = await countNearbyReports(lat, lon, 48, 500);
  const clima = await corroborarConClima(geo.sector_id || geo.sector_cercano_id, categoria);

  // Directriz C.R.A.: si cae en polígono Prioridad "Alto" o acción "Preservación"/"Restauración", elevar a severidad crítica
  if (geo.requiere_severidad_critica) {
    severidad = 'critica';
  }

  let prioridad: string = geo.prioridad;
  if ((cercanos >= 2 || severidad === 'critica') && prioridad !== 'FUERA_DE_ZONA') {
    prioridad = 'ALTA';
  }

  const radicado = String(
    item.radicado_local || item.local_id || generarRadicado(geo.sector_id || geo.sector_cercano_id)
  );
  const clientUuid = (item.client_uuid || item.uuid || item.radicado_local || item.local_id || null) as
    | string
    | null;

  const { reporte, duplicado } = await createReporte({
    client_uuid: clientUuid,
    radicado_local: radicado,
    creado_offline_at: (item.fecha_hora_local || item.creado_offline_at || item.created_at || item.timestamp_local || null) as
      | string
      | null,
    latitud: geo.latitud,
    longitud: geo.longitud,
    precision_gps: geo.precision_gps,
    sector_id: geo.sector_id,
    dentro_poligono: geo.dentro_poligono,
    distancia_manglar_m: geo.distancia_manglar_m,
    prioridad,
    severidad,
    categoria,
    descripcion: String(item.descripcion || item.audio_transcript || item.detalle || ''),
    foto_base64_o_path: foto,
    foto_hash: fotoHash,
    video_data_url: video,
    fotos: fotos,
    audio_transcript: audioTranscript,
    perfil_actor: String(perfil.tipo || item.perfil_actor || item.perfil || item.actor_tipo || 'ciudadano'),
    nombre_actor: (perfil.nombre || item.nombre_actor || item.actor_nombre || null) as string | null,
    institucion: (perfil.institucion || item.institucion || null) as string | null,
    anonimo:
      perfil.anonimo !== undefined
        ? Boolean(perfil.anonimo)
        : item.anonimo !== undefined
          ? Boolean(item.anonimo)
          : true,
    contacto_privado: (perfil.contacto || item.contacto || null) as string | null,
    reportes_cercanos_48h: cercanos,
    corroboracion_clima: clima,
    estado_expediente: 'recibido',
  });

  if (duplicado) {
    return { reporte, geo, duplicado: true };
  }

  broadcastEvento('nuevo_reporte', { reporte, geo });

  const ejecutarIA = async () => {
    const ia = await validarConIA(reporte, geo);
    await saveAnalisisIA(reporte.id, ia);

    let nuevoEstado = 'recibido';
    let nuevaPrioridad = reporte.prioridad || 'MEDIA';
    if (ia.es_spam || ia.score_confianza < 50) {
      nuevoEstado = 'descartado';
      nuevaPrioridad = 'CONTROLADA';
    } else if (ia.score_confianza >= 80 && !geo.fuera_de_ecosistema) {
      nuevoEstado = 'validado';
      nuevaPrioridad = 'ALTA';
    }

    const actualizado = await updateReporteEstado(reporte.id, nuevoEstado, null, nuevaPrioridad);
    broadcastEvento('reporte_validado_ia', { reporte: actualizado, analisis_ia: ia });
    return { actualizado, ia };
  };

  if (item.esperar_ia === true) {
    const { actualizado, ia } = await ejecutarIA();
    return { reporte: actualizado, analisis_ia: ia, geo, duplicado: false };
  }

  void ejecutarIA().catch((err: unknown) => {
    console.error('[ia_async] Error:', (err as Error).message);
  });

  return { reporte, geo, duplicado: false };
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const allReportes = await listReportes({
      sector: sp.get('sector'),
      estado: sp.get('estado'),
      categoria: sp.get('categoria'),
      desde: sp.get('desde'),
      hasta: sp.get('hasta'),
      limit: sp.get('page') ? 1000 : sp.get('limit'),
    });
    const pageParam = sp.get('page');
    if (pageParam) {
      const limitNum = Math.max(1, Math.min(100, Number(sp.get('limit') || 10)));
      const total = allReportes.length;
      const totalPaginas = Math.max(1, Math.ceil(total / limitNum));
      const pageNum = Math.max(1, Math.min(totalPaginas, Number(pageParam) || 1));
      const slice = allReportes.slice((pageNum - 1) * limitNum, pageNum * limitNum);
      return NextResponse.json({
        ok: true,
        total,
        page: pageNum,
        limit: limitNum,
        total_paginas: totalPaginas,
        reportes: slice,
      });
    }
    return NextResponse.json({ ok: true, total: allReportes.length, reportes: allReportes });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown> | Array<Record<string, unknown>>;
    const isBatch = Array.isArray(body) || Array.isArray((body as Record<string, unknown>)?.reportes);

    if (isBatch) {
      const items = Array.isArray(body)
        ? body
        : ((body as Record<string, unknown>).reportes as Array<Record<string, unknown>>);
      const resultados = [];
      const errores = [];
      for (let i = 0; i < items.length; i++) {
        try {
          resultados.push(await procesarUnReporte(items[i]));
        } catch (err) {
          errores.push({
            index: i,
            radicado_local: items[i]?.radicado_local || items[i]?.client_uuid || items[i]?.local_id || null,
            error: (err as Error).message,
          });
        }
      }
      return NextResponse.json(
        {
          ok: true,
          modo: 'lote_offline',
          procesados: resultados.length,
          errores: errores.length,
          resultados,
          detalles_errores: errores,
        },
        { status: 201 }
      );
    }

    const result = await procesarUnReporte((body as Record<string, unknown>) || {});
    return NextResponse.json({ ok: true, ...result }, { status: result.duplicado ? 200 : 201 });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 400 });
  }
}
