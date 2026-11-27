import type { AnalisisIAInput, ReporteRecord } from './db';
import type { ValidacionGeoResult } from './geoespacial';

const SYSTEM_PROMPT_CRA = `Eres un inspector ambiental experto de la C.R.A. (Corporación Autónoma Regional del Atlántico) especializado en ecosistemas de manglar (Rhizophora mangle, Avicennia germinans, Laguncularia racemosa).

Tu labor es evaluar reportes ciudadanos para evitar fraudes, sabotajes y clasificar evidencias.
Debes analizar la información/imagen y responder ESTRICTAMENTE en formato JSON válido sin markdown:
{
  "es_manglar_o_humedal": boolean,
  "elementos_visibles": ["raices_zancudas", "fango_salobre", "tocones_cortados", "agua_oleosa", "humo"],
  "coincide_con_reporte": boolean,
  "tipo_amenaza_detectada": "tala" | "relleno" | "vertimiento" | "quema" | "residuos" | "taponamiento" | "ninguna_amenaza" | "no_concluyente",
  "es_spam_o_sabotaje": boolean,
  "motivo_evaluacion": "Explicación concisa y técnica de 1-2 frases del hallazgo",
  "score_confianza_ia": number
}`;

const SPAM_KEYWORDS = ['prueba', 'test', 'hola', 'jajaja', 'meme', 'selfie', 'asdf', 'spam'];

export function evaluacionHeuristica(
  reporte: Pick<ReporteRecord, 'categoria' | 'descripcion' | 'foto_base64_o_path'>,
  geoInfo: ValidacionGeoResult
): AnalisisIAInput {
  const desc = String(reporte.descripcion || '').toLowerCase().trim();
  const cat = String(reporte.categoria || '').toLowerCase();
  const tieneFoto = Boolean(reporte.foto_base64_o_path && String(reporte.foto_base64_o_path).length > 30);

  let score = 55;
  const elementos: string[] = [];
  let esSpam = false;

  if (geoInfo.dentro_poligono) {
    score += 22;
    elementos.push('coordenada_dentro_poligono_cra');
  } else if (geoInfo.en_zona_amortiguamiento) {
    score += 12;
    elementos.push('zona_amortiguamiento_500m');
  } else if (geoInfo.fuera_de_ecosistema) {
    score -= 35;
    elementos.push('fuera_de_ecosistema_2km');
  }

  if (tieneFoto) {
    score += 15;
    elementos.push('evidencia_fotografica_adjunta');
  } else {
    score -= 10;
  }

  if (desc.length >= 15) score += 8;
  if (SPAM_KEYWORDS.some((k) => desc === k || desc.startsWith(`${k} `))) {
    esSpam = true;
    score = Math.min(score, 25);
  }

  if (geoInfo.precision_gps != null && geoInfo.precision_gps <= 15) {
    score += 5;
    elementos.push('gps_alta_precision');
  }

  score = Math.max(0, Math.min(100, score));

  let tipo = 'no_concluyente';
  if (cat.includes('tala')) tipo = 'tala';
  else if (cat.includes('relleno')) tipo = 'relleno';
  else if (cat.includes('vertimiento') || cat.includes('contamin')) tipo = 'vertimiento';
  else if (cat.includes('quema') || cat.includes('incendio')) tipo = 'quema';
  else if (cat.includes('residuo') || cat.includes('basura')) tipo = 'residuos';
  else if (cat.includes('taponamiento') || cat.includes('cano')) tipo = 'taponamiento';
  else if (cat.includes('positivo') || cat.includes('fauna') || cat.includes('plantula')) {
    tipo = 'ninguna_amenaza';
  }

  const motivo = esSpam
    ? 'Posible reporte de prueba o texto no concluyente detectado por filtro preliminar.'
    : geoInfo.fuera_de_ecosistema
      ? `Ubicación a ${geoInfo.distancia_manglar_m} m del manglar (>2 km); requiere verificación manual antes de abrir expediente.`
      : `Validación preliminar coherente en ${geoInfo.sector_nombre} (${geoInfo.dentro_poligono ? 'dentro de polígono C.R.A.' : 'zona de amortiguamiento'}).`;

  return {
    es_manglar: !geoInfo.fuera_de_ecosistema,
    coincide_reporte: !esSpam && !geoInfo.fuera_de_ecosistema,
    es_spam: esSpam,
    tipo_amenaza: tipo,
    elementos_visibles: elementos,
    score_confianza: score,
    motivo,
    modelo_usado: 'heuristico_local_cra (configurar DEEPSEEK_API_KEY para visión IA)',
    respuesta_ia_raw: { modo: 'heuristico', geo_dentro: geoInfo.dentro_poligono, tiene_foto: tieneFoto },
  };
}

export async function validarConIA(
  reporte: Pick<ReporteRecord, 'categoria' | 'descripcion' | 'foto_base64_o_path'>,
  geoInfo: ValidacionGeoResult
): Promise<AnalisisIAInput> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    return evaluacionHeuristica(reporte, geoInfo);
  }

  const apiUrl = process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions';
  const model = process.env.DEEPSEEK_VISION_MODEL || 'deepseek-chat';

  const userText =
    `Categoría alegada: ${reporte.categoria}\n` +
    `Descripción del usuario: ${reporte.descripcion || 'Sin descripción'}\n` +
    `Ubicación: ${geoInfo.sector_nombre} (dentro_poligono=${geoInfo.dentro_poligono}, distancia_m=${geoInfo.distancia_manglar_m})`;

  const userContent: Array<Record<string, unknown>> = [{ type: 'text', text: userText }];
  if (reporte.foto_base64_o_path && /^data:image\/|^https?:\/\//.test(reporte.foto_base64_o_path)) {
    userContent.push({ type: 'image_url', image_url: { url: reporte.foto_base64_o_path } });
  }

  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT_CRA },
          { role: 'user', content: userContent.length > 1 ? userContent : userText },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!resp.ok) throw new Error(`HTTP ${resp.status} desde API IA`);

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data?.choices?.[0]?.message?.content || '{}';
    const cleaned = rawContent.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;

    return {
      es_manglar: Boolean(parsed.es_manglar_o_humedal),
      coincide_reporte: Boolean(parsed.coincide_con_reporte),
      es_spam: Boolean(parsed.es_spam_o_sabotaje),
      tipo_amenaza: String(parsed.tipo_amenaza_detectada || 'no_concluyente'),
      elementos_visibles: Array.isArray(parsed.elementos_visibles)
        ? parsed.elementos_visibles.map(String)
        : [],
      score_confianza: Math.max(0, Math.min(100, Math.round(Number(parsed.score_confianza_ia ?? 60)))),
      motivo: String(parsed.motivo_evaluacion || 'Evaluado por modelo de visión IA.'),
      modelo_usado: model,
      respuesta_ia_raw: parsed,
    };
  } catch (err) {
    const fallback = evaluacionHeuristica(reporte, geoInfo);
    fallback.motivo = `${fallback.motivo} [Fallback por indisponibilidad IA: ${(err as Error).message}]`;
    return fallback;
  }
}
