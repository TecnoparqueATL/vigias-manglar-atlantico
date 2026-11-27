import { NextRequest, NextResponse } from 'next/server';
import { createReporte, saveAnalisisIA } from '@/lib/db';
import {
  buscarMunicipioSinManglar,
  buscarPuntoReferencia,
  extraerCategoriaSMS,
  generarMensajeConfirmacionSMS,
  PUNTOS_REFERENCIA_PESQUEROS,
  PALABRAS_CLAVE_AMENAZA,
  getListaLugaresManejados,
} from '@/lib/pescadores';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    let telefono = '+573000000000';
    let texto = '';
    let remitente = '';
    let puntoId = '';
    let isHttpSms = false;

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => ({}));

      // 1. Soporte nativo para Webhook de httpSMS (CloudEvent format)
      // Doc: https://httpsms.com/docs/webhooks/
      if (body.type === 'message.phone.received' && body.data) {
        isHttpSms = true;
        telefono = String(body.data.contact || telefono);
        texto = String(body.data.content || '');
        remitente = `Pescador (${telefono})`;
      } else {
        // Formato estándar JSON
        telefono = String(body.telefono || body.phone || body.From || telefono).replace('whatsapp:', '');
        texto = String(body.texto || body.mensaje || body.message || body.Body || '');
        remitente = String(body.remitente || body.nombre || '');
        puntoId = String(body.punto_id || '');
      }
    } else {
      // Form urlencoded (Twilio SMS y Twilio WhatsApp standard)
      const formData = await req.formData().catch(() => null);
      if (formData) {
        telefono = String(formData.get('From') || formData.get('telefono') || telefono).replace('whatsapp:', '');
        texto = String(formData.get('Body') || formData.get('texto') || '');
        remitente = String(formData.get('remitente') || '');
        puntoId = String(formData.get('punto_id') || '');
      }
    }

    if (!texto.trim()) {
      return NextResponse.json(
        { ok: false, error: 'Debe proporcionar el texto de la denuncia por SMS.' },
        { status: 400 }
      );
    }

    // 1. Identificar punto de referencia pesquero (sin forzar Mallorquín por defecto)
    let punto = PUNTOS_REFERENCIA_PESQUEROS.find((p) => p.id === puntoId) || null;
    if (!punto) {
      punto = buscarPuntoReferencia(texto);
    }
    const municipioSinManglar = !punto ? buscarMunicipioSinManglar(texto) : null;

    // 2. Extraer categoría e infracción ambiental con reglas semánticas
    const catInfo = extraerCategoriaSMS(texto);
    const fueraDeZona = !punto;

    // Filtrar mensajes SMS que no tienen relación con manglares o alertas ambientales
    if (!catInfo.esAmbiental) {
      if (!contentType.includes('application/json')) {
        return new NextResponse('<?xml version="1.0" encoding="UTF-8"?><Response/>', {
          status: 200,
          headers: { 'Content-Type': 'text/xml; charset=utf-8' },
        });
      }
      return NextResponse.json({
        ok: true,
        filtrado: true,
        relacionado_manglar: false,
        motivo: 'SMS filtrado: el mensaje no está relacionado con manglares o alertas ambientales.',
      });
    }

    const esSpamONoAmbiental = false;

    const latFinal = punto ? punto.lat : (municipioSinManglar ? municipioSinManglar.lat : 10.9685);
    const lonFinal = punto ? punto.lon : (municipioSinManglar ? municipioSinManglar.lon : -74.7813);
    const nombreLugar = punto
      ? punto.nombre
      : (municipioSinManglar ? municipioSinManglar.nombre : 'Ubicación fuera de zonas de manglar');
    const sectorNombreFinal = punto ? punto.sector_nombre : nombreLugar;
    const prioridadFinal = fueraDeZona ? 'FUERA_DE_ZONA' : catInfo.prioridad;
    const estadoFinal = esSpamONoAmbiental ? 'descartado' : 'recibido';

    // 3. Crear expediente en PostgreSQL con clasificación espacial real
    const clientUuid = `sms-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const { reporte } = await createReporte({
      client_uuid: clientUuid,
      radicado_local: `SMS-${Date.now().toString().slice(-4)}`,
      creado_offline_at: new Date().toISOString(),
      latitud: latFinal,
      longitud: lonFinal,
      precision_gps: punto ? 35 : 500,
      sector_id: punto ? punto.sector_id : null,
      dentro_poligono: Boolean(punto),
      prioridad: prioridadFinal,
      categoria: catInfo.categoria,
      descripcion: `[Canal SMS 2G / Celular Básico] ${texto}`,
      perfil_actor: isHttpSms ? 'Pescador artesanal (httpSMS Gateway)' : 'Pescador artesanal (SMS 2G)',
      nombre_actor: remitente ? `${remitente} (${telefono})` : `Pescador artesanal (${telefono})`,
      institucion: punto?.cofradia_pesquera || (fueraDeZona ? nombreLugar : 'Red de Casetas Pesqueras C.R.A.'),
      contacto_privado: telefono,
      audio_transcript: `SMS recibido desde ${telefono}: "${texto}"`,
      estado_expediente: estadoFinal,
    });

    await saveAnalisisIA(reporte.id, {
      es_manglar: Boolean(punto),
      coincide_reporte: Boolean(punto) && catInfo.esAmbiental,
      es_spam: esSpamONoAmbiental,
      tipo_amenaza: catInfo.esAmbiental ? catInfo.categoria : 'no_concluyente',
      elementos_visibles: [fueraDeZona ? 'sms_fuera_de_manglar' : 'sms_toponimia_manglar'],
      score_confianza: esSpamONoAmbiental ? 15 : fueraDeZona ? 35 : 82,
      motivo: esSpamONoAmbiental
        ? `Descartado automáticamente: ubicación fuera de zonas de manglar (${nombreLugar}) y sin infracción ambiental C.R.A.`
        : fueraDeZona
          ? `Ubicación reportada (${nombreLugar}) no coincide con los 4 sectores oficiales de manglar del Atlántico; requiere verificación.`
          : `Toponimia validada en ${punto!.sector_nombre} (${punto!.nombre}).`,
      modelo_usado: 'filtro_semantico_sms_cra',
      respuesta_ia_raw: { fueraDeZona, esAmbiental: catInfo.esAmbiental, nombreLugar },
    });

    const expedienteCodigo = `VM-2026-${String(reporte.id).padStart(4, '0')}`;
    const respuestaSms = generarMensajeConfirmacionSMS(expedienteCodigo, nombreLugar, fueraDeZona);

    // 4. Si está configurada la API de httpSMS, enviar SMS de confirmación al pescador
    const httpsmsKey = process.env.HTTPSMS_API_KEY;
    if (httpsmsKey && telefono && telefono !== '+573000000000') {
      try {
        await fetch('https://api.httpsms.com/v1/messages/send', {
          method: 'POST',
          headers: {
            'x-api-key': httpsmsKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            content: respuestaSms,
            to: telefono,
          }),
        });
      } catch (e) {
        console.warn('No se pudo despachar SMS por httpSMS:', e);
      }
    }

    // Respuesta TwiML XML si proviene de Twilio (form-urlencoded)
    if (!contentType.includes('application/json')) {
      const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${respuestaSms}</Message>
</Response>`;
      return new NextResponse(twiml, {
        status: 200,
        headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      });
    }

    return NextResponse.json({
      ok: true,
      servicio: 'Línea SMS 2G C.R.A. — Inclusión Tecnológica de Pescadores Artesanales',
      canal: isHttpSms ? 'HTTPSMS_GATEWAY_ANDROID' : 'SMS_2G_PESCADORES',
      expediente_codigo: expedienteCodigo,
      reporte_id: reporte.id,
      punto_referencia: nombreLugar,
      coordenadas: { lat: latFinal, lon: lonFinal },
      sector: sectorNombreFinal,
      categoria_detectada: catInfo.categoria,
      prioridad: prioridadFinal,
      en_lista_lugares: Boolean(punto),
      tiene_palabras_clave_amenaza: catInfo.esAmbiental,
      remitente: remitente || `Pescador (${telefono})`,
      mensaje_sms_respuesta: respuestaSms,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.error('Error en /api/sms:', errMsg);
    return NextResponse.json({ ok: false, error: errMsg }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    servicio: 'Línea SMS 2G C.R.A. — Inclusión Tecnológica de Pescadores Artesanales',
    descripcion:
      'Endpoint para recepción de denuncias ambientales vía SMS tradicional o llamadas 2G desde teléfonos básicos sin cámara ni internet. Compatible con Twilio y httpSMS.',
    gateways_compatibles: ['Twilio SMS / WhatsApp', 'httpSMS Android Gateway (NdoleStudio)', 'API REST JSON'],
    numero_linea_sms: '+57 320 000 CRA (SMS Corto: 85272)',
    total_puntos_referencia_pesqueros: PUNTOS_REFERENCIA_PESQUEROS.length,
    palabras_clave_amenaza: PALABRAS_CLAVE_AMENAZA,
    lugares_manejados: getListaLugaresManejados(),
    puntos_referencia: PUNTOS_REFERENCIA_PESQUEROS.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      sector: p.sector_nombre,
      coordenadas: [p.lat, p.lon],
      cofradia: p.cofradia_pesquera,
    })),
    ejemplo_envio_sms: {
      metodo: 'POST',
      url: '/hackaton/api/sms',
      cuerpo_json: {
        telefono: '+573104567890',
        remitente: 'Don Pedro (Pescador Las Flores)',
        texto: 'Estan quemando mangle cerca al tajamar de bocas de ceniza con mucho humo',
      },
    },
  });
}
