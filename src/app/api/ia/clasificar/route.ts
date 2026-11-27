import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CATEGORIAS_VALIDAS = [
  'Tala de mangle',
  'Quema o incendio',
  'Mortandad de fauna / peces',
  'Relleno o escombros',
  'Contaminación hídrica / vertimiento',
  'Basura / Residuos sólidos',
  'Taponamiento de caño',
  'Avistamiento positivo / recuperación',
  'Otro hallazgo ambiental',
] as const;

const SYSTEM_PROMPT_CLASIFICADOR = `Eres el clasificador de inteligencia artificial de la C.R.A. (Corporación Autónoma Regional del Atlántico) para reportes de manglares.
Dado el relato o transcripción de voz de un ciudadano en el manglar (quien puede estar en una lancha, vehículo o con manos ocupadas), debes identificar con máxima precisión la categoría de afectación ecológica, la prioridad de inspección y un resumen conciso.

Las únicas categorías válidas son:
- "Tala de mangle" (corte de ramas, árboles caídos, motosierras, hachas, extracción de madera)
- "Quema o incendio" (humo, fuego, cenizas, quema de socas, conatos)
- "Mortandad de fauna / peces" (peces muertos, cangrejos, aves, animales flotando, malos olores)
- "Relleno o escombros" (volquetas botando tierra, cemento, ladrillos, invasión de orillas)
- "Contaminación hídrica / vertimiento" (petróleo, gasolina, aceite, espuma, aguas negras, químicos)
- "Basura / Residuos sólidos" (plásticos, botellas, bolsas, llantas, basureros satélite)
- "Taponamiento de caño" (canales o caños secos, bloqueados por sedimentos o empalizadas)
- "Avistamiento positivo / recuperación" (plántulas sanas, aves migratorias, reforestación exitosa)
- "Otro hallazgo ambiental" (situaciones no cubiertas)

Debes responder ESTRICTAMENTE en formato JSON válido sin bloques markdown:
{
  "categoria": "Nombre exacto de la categoría",
  "prioridad": "ALTA" | "MEDIA" | "REVISION",
  "confianza": number,
  "resumen_ia": "Explicación concisa de 1 frase del motivo de la clasificación",
  "palabras_clave": ["palabra1", "palabra2"]
}`;

function clasificacionHeuristica(texto: string) {
  const t = texto.toLowerCase();
  if (t.includes('tala') || t.includes('motosierra') || t.includes('hacha') || t.includes('cortar') || t.includes('madera')) {
    return {
      categoria: 'Tala de mangle',
      prioridad: 'ALTA' as const,
      confianza: 92,
      resumen_ia: 'Se identificaron indicios claros de deforestación o tala de mangle.',
      palabras_clave: ['tala', 'madera'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('quema') || t.includes('fuego') || t.includes('humo') || t.includes('incendio') || t.includes('ceniza')) {
    return {
      categoria: 'Quema o incendio',
      prioridad: 'ALTA' as const,
      confianza: 95,
      resumen_ia: 'Se identificó conato de incendio o quema activa en área forestal.',
      palabras_clave: ['quema', 'fuego'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('pez') || t.includes('peces') || t.includes('muert') || t.includes('pescado') || t.includes('fauna')) {
    return {
      categoria: 'Mortandad de fauna / peces',
      prioridad: 'ALTA' as const,
      confianza: 90,
      resumen_ia: 'Se detectó alerta por mortandad biológica en el cuerpo de agua.',
      palabras_clave: ['peces', 'muertos'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('relleno') || t.includes('escombro') || t.includes('volqueta') || t.includes('cemento') || t.includes('tierra')) {
    return {
      categoria: 'Relleno o escombros',
      prioridad: 'MEDIA' as const,
      confianza: 88,
      resumen_ia: 'Se identificó depósito no autorizado de escombros o relleno.',
      palabras_clave: ['relleno', 'escombros'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('petroleo') || t.includes('aceite') || t.includes('gasolina') || t.includes('quimico') || t.includes('vertimiento') || t.includes('espuma')) {
    return {
      categoria: 'Contaminación hídrica / vertimiento',
      prioridad: 'ALTA' as const,
      confianza: 93,
      resumen_ia: 'Se detectó presunta contaminación por hidrocarburos o vertimientos.',
      palabras_clave: ['contaminación', 'químicos'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('basura') || t.includes('plastico') || t.includes('botella') || t.includes('bolsa') || t.includes('desecho')) {
    return {
      categoria: 'Basura / Residuos sólidos',
      prioridad: 'MEDIA' as const,
      confianza: 85,
      resumen_ia: 'Se reportó acumulación de residuos sólidos o plásticos.',
      palabras_clave: ['basura', 'residuos'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('taponado') || t.includes('bloqueado') || t.includes('caño') || t.includes('canal') || t.includes('sedimento')) {
    return {
      categoria: 'Taponamiento de caño',
      prioridad: 'MEDIA' as const,
      confianza: 87,
      resumen_ia: 'Se identificó obstrucción en el flujo hidrológico del caño.',
      palabras_clave: ['caño', 'bloqueo'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  if (t.includes('positivo') || t.includes('plantula') || t.includes('ave') || t.includes('nido') || t.includes('sano')) {
    return {
      categoria: 'Avistamiento positivo / recuperación',
      prioridad: 'REVISION' as const,
      confianza: 89,
      resumen_ia: 'Se registró monitoreo biológico favorable de regeneración.',
      palabras_clave: ['recuperación', 'plántulas'],
      modelo: 'reglas_semanticas_cra',
    };
  }
  return {
    categoria: 'Otro hallazgo ambiental',
    prioridad: 'MEDIA' as const,
    confianza: 70,
    resumen_ia: 'Reporte clasificado como hallazgo general pendiente de inspección.',
    palabras_clave: [],
    modelo: 'reglas_semanticas_cra',
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { texto?: string };
    const texto = String(body.texto || '').trim();

    if (!texto || texto.length < 3) {
      return NextResponse.json(
        { ok: false, error: 'Texto insuficiente para clasificar' },
        { status: 400 }
      );
    }

    const apiKey = process.env.DEEPSEEK_API_KEY;
    const apiUrl = process.env.DEEPSEEK_API_URL || 'https://api.deepseek.com/chat/completions';
    const model = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

    // Si no hay API key de DeepSeek, usar clasificador heurístico avanzado
    if (!apiKey) {
      const heuristico = clasificacionHeuristica(texto);
      return NextResponse.json({ ok: true, ...heuristico });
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
            { role: 'system', content: SYSTEM_PROMPT_CLASIFICADOR },
            { role: 'user', content: `Relato de voz del ciudadano: "${texto}"` },
          ],
        }),
        signal: AbortSignal.timeout(6000),
      });

      if (!resp.ok) {
        throw new Error(`DeepSeek API status ${resp.status}`);
      }

      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };

      const raw = data?.choices?.[0]?.message?.content || '{}';
      const clean = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(clean) as Record<string, unknown>;

      const catEncontrada = CATEGORIAS_VALIDAS.find(
        (c) => c.toLowerCase() === String(parsed.categoria || '').toLowerCase()
      ) || clasificacionHeuristica(texto).categoria;

      return NextResponse.json({
        ok: true,
        categoria: catEncontrada,
        prioridad: String(parsed.prioridad || 'MEDIA'),
        confianza: Math.max(0, Math.min(100, Math.round(Number(parsed.confianza ?? 90)))),
        resumen_ia: String(parsed.resumen_ia || 'Clasificado exitosamente por DeepSeek AI.'),
        palabras_clave: Array.isArray(parsed.palabras_clave) ? parsed.palabras_clave : [],
        modelo: 'DeepSeek AI (ManglarGuard)',
      });
    } catch {
      // Fallback transparente a reglas semánticas si hay timeout o latencia
      const fallback = clasificacionHeuristica(texto);
      return NextResponse.json({ ok: true, ...fallback });
    }
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
