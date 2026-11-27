import { NextRequest, NextResponse } from 'next/server';
import { createReporte } from '@/lib/db';
import {
  buscarPuntoReferencia,
  extraerCategoriaSMS,
  generarMensajeConfirmacionSMS,
  PUNTOS_REFERENCIA_PESQUEROS,
} from '@/lib/pescadores';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    let telefono = '+573000000000';
    let texto = '';
    let remitente = '';
    let puntoId = '';

    const contentType = req.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      const body = await req.json().catch(() => ({}));
      telefono = String(body.telefono || body.phone || body.From || telefono);
      texto = String(body.texto || body.mensaje || body.message || body.Body || '');
      remitente = String(body.remitente || body.nombre || '');
      puntoId = String(body.punto_id || '');
    } else {
      // Form urlencoded (Twilio / GSM gateway standard)
      const formData = await req.formData().catch(() => null);
      if (formData) {
        telefono = String(formData.get('From') || formData.get('telefono') || telefono);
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

    // 1. Identificar punto de referencia pesquero (toponimia local)
    let punto = PUNTOS_REFERENCIA_PESQUEROS.find((p) => p.id === puntoId);
    if (!punto) {
      punto = buscarPuntoReferencia(texto);
    }

    // 2. Extraer categoría e infracción ambiental con reglas semánticas
    const catInfo = extraerCategoriaSMS(texto);

    // 3. Crear expediente formal en PostgreSQL
    const clientUuid = `sms-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const { reporte } = await createReporte({
      client_uuid: clientUuid,
      radicado_local: `SMS-${Date.now().toString().slice(-4)}`,
      creado_offline_at: new Date().toISOString(),
      latitud: punto.lat,
      longitud: punto.lon,
      precision_gps: 35,
      sector_id: punto.sector_id,
      dentro_poligono: true,
      prioridad: catInfo.prioridad,
      categoria: catInfo.categoria,
      descripcion: `[Canal SMS 2G / Celular Básico] ${texto}`,
      perfil_actor: 'Pescador artesanal (SMS 2G)',
      nombre_actor: remitente ? `${remitente} (${telefono})` : `Pescador artesanal (${telefono})`,
      institucion: punto.cofradia_pesquera || 'Red de Casetas Pesqueras C.R.A.',
      contacto_privado: telefono,
      audio_transcript: `SMS recibido desde ${telefono}: "${texto}"`,
      estado_expediente: 'recibido',
    });

    const expedienteCodigo = `VM-2026-${String(reporte.id).padStart(4, '0')}`;
    const respuestaSms = generarMensajeConfirmacionSMS(expedienteCodigo, punto.nombre);

    return NextResponse.json({
      ok: true,
      servicio: 'Línea SMS 2G C.R.A. — Inclusión Tecnológica de Pescadores Artesanales',
      canal: 'SMS_2G_PESCADORES',
      expediente_codigo: expedienteCodigo,
      reporte_id: reporte.id,
      punto_referencia: punto.nombre,
      coordenadas: { lat: punto.lat, lon: punto.lon },
      sector: punto.sector_nombre,
      categoria_detectada: catInfo.categoria,
      prioridad: catInfo.prioridad,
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
      'Endpoint para recepción de denuncias ambientales vía SMS tradicional o llamadas 2G desde teléfonos básicos sin cámara ni internet.',
    numero_linea_sms: '+57 320 000 CRA (SMS Corto: 85272)',
    total_puntos_referencia_pesqueros: PUNTOS_REFERENCIA_PESQUEROS.length,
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
