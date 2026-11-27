// Prueba end-to-end automatizada de todos los endpoints del Backend
process.env.PORT = process.env.TEST_PORT || '3199';
const assert = require('assert');
const { start } = require('../server');
const db = require('../backend/db');

async function run() {
  const server = await start();
  const base = `http://127.0.0.1:${process.env.PORT}`;
  try {
    // 1. /salud
    const salud = await fetch(`${base}/salud`).then(r => r.json());
    assert.strictEqual(salud.ok, true);
    console.log('✓ GET /salud ->', salud.db_mode);

    // 2. /api/sectores
    const sec = await fetch(`${base}/api/sectores`).then(r => r.json());
    assert.strictEqual(sec.total, 4);
    console.log('✓ GET /api/sectores ->', sec.total, 'sectores');

    // 3. /api/capas/manglar
    const capa = await fetch(`${base}/api/capas/manglar`).then(r => r.json());
    assert.strictEqual(capa.type, 'FeatureCollection');
    console.log('✓ GET /api/capas/manglar -> FeatureCollection OK');

    // 4. POST /api/geo/validar (Mallorquín + punto lejano)
    const geoIn = await fetch(`${base}/api/geo/validar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 11.038, lon: -74.876, accuracy: 8 })
    }).then(r => r.json());
    assert.strictEqual(geoIn.ok, true);
    assert.strictEqual(geoIn.sector_cercano_id, 'mallorquin');
    console.log('✓ POST /api/geo/validar (Mallorquín) ->', geoIn.prioridad, 'dist:', geoIn.distancia_manglar_m, 'm');

    const geoOut = await fetch(`${base}/api/geo/validar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 4.711, lon: -74.072, accuracy: 10 })
    }).then(r => r.json());
    assert.strictEqual(geoOut.fuera_de_ecosistema, true);
    assert.strictEqual(geoOut.prioridad, 'FUERA_DE_ZONA');
    console.log('✓ POST /api/geo/validar (Bogotá fuera de zona) ->', geoOut.prioridad);

    // 5. POST /api/reportes (contrato anidado oficial ESPECIFICACION_FORMULARIO_REPORTE.md + lote offline + idempotencia)
    const rad1 = 'RAD-MAL-20261127-' + String(Date.now()).slice(-3);
    const batch = await fetch(`${base}/api/reportes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportes: [
          {
            radicado_local: rad1,
            fecha_hora_local: '2026-11-27T10:00:00-05:00',
            ubicacion: {
              latitud: 11.038055,
              longitud: -74.876041,
              precision_metros: 4.2,
              sector_identificado: 'mallorquin_bocas_ceniza',
              dentro_poligono_cra: true
            },
            categoria: 'tala',
            severidad: 'critica',
            descripcion: 'Corte con motosierra de 5 árboles de mangle rojo cerca del sendero',
            foto_base64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsL',
            perfil_usuario: {
              tipo: 'colegio_prae',
              institucion: 'Colegio San José de Barranquilla',
              anonimo: false,
              contacto: 'docente.ambiental@sanjose.edu.co'
            },
            esperar_ia: true
          }
        ]
      })
    }).then(r => r.json());
    assert.strictEqual(batch.ok, true);
    assert.strictEqual(batch.procesados, 1);
    const createdId = batch.resultados[0].reporte.id;
    assert.strictEqual(batch.resultados[0].reporte.radicado_local, rad1);
    assert.strictEqual(batch.resultados[0].reporte.prioridad, 'ALTA');
    console.log('✓ POST /api/reportes (contrato formulario anidado + IA) -> id:', createdId, 'radicado:', rad1, 'score:', batch.resultados[0].analisis_ia.score_confianza);

    // Idempotencia (re-envío mismo radicado_local)
    const dup = await fetch(`${base}/api/reportes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        radicado_local: rad1,
        ubicacion: { latitud: 11.038055, longitud: -74.876041 },
        categoria: 'tala'
      })
    }).then(r => r.json());
    assert.strictEqual(dup.duplicado, true);
    console.log('✓ Idempotencia offline (radicado_local) -> duplicado=true OK');

    // 6. GET /api/reportes & PATCH /api/reportes/:id/estado
    const list = await fetch(`${base}/api/reportes`).then(r => r.json());
    assert.ok(list.total >= 1);
    const patched = await fetch(`${base}/api/reportes/${createdId}/estado`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado: 'en_inspeccion', notas_cra: 'Patrulla ambiental despachada' })
    }).then(r => r.json());
    assert.strictEqual(patched.reporte.estado_expediente, 'en_inspeccion');
    console.log('✓ PATCH /api/reportes/:id/estado -> en_inspeccion OK');

    // 7. GET /api/telemetria/actual (Open-Meteo en vivo)
    const tel = await fetch(`${base}/api/telemetria/actual`).then(r => r.json());
    assert.strictEqual(tel.ok, true);
    assert.strictEqual(tel.sectores.length, 4);
    console.log('✓ GET /api/telemetria/actual ->', tel.sectores[0].sector_id, tel.sectores[0].temperatura + '°C', 'estrés:', tel.sectores[0].indice_estres);

    // 8. Exportadores GeoJSON y CSV
    const gj = await fetch(`${base}/api/exportar/geojson`).then(r => r.json());
    assert.strictEqual(gj.type, 'FeatureCollection');
    assert.ok(gj.features.length >= 1);
    const csv = await fetch(`${base}/api/exportar/csv`).then(r => r.text());
    assert.ok(csv.includes('fecha_utc,latitud,longitud'));
    console.log('✓ GET /api/exportar/geojson & /csv -> OK');

    // 9. Dashboard resumen
    const dash = await fetch(`${base}/api/dashboard/resumen`).then(r => r.json());
    assert.strictEqual(dash.ok, true);
    console.log('✓ GET /api/dashboard/resumen -> total reportes:', dash.totales.reportes);

    console.log('\n✅ TODAS LAS PRUEBAS DEL BACKEND PASARON EXITOSAMENTE');
  } finally {
    server.close();
    await db.close();
  }
}

run().catch(err => {
  console.error('❌ FALLO EN PRUEBA:', err);
  process.exit(1);
});
