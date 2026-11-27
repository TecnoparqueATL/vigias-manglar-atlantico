import assert from 'assert';

const PORT = process.env.TEST_PORT || '3205';
const BASE = `http://127.0.0.1:${PORT}/hackaton`;

async function run() {
  // 1. /api/salud
  const salud = await fetch(`${BASE}/api/salud`).then((r) => r.json());
  assert.strictEqual(salud.ok, true);
  assert.strictEqual(salud.base_path, '/hackaton');
  console.log('OK GET /hackaton/api/salud ->', salud.db_mode);

  // 2. /api/sectores
  const sec = await fetch(`${BASE}/api/sectores`).then((r) => r.json());
  assert.strictEqual(sec.total, 4);
  console.log('OK GET /hackaton/api/sectores ->', sec.total, 'sectores');

  // 3. /api/capas/manglar
  const capa = await fetch(`${BASE}/api/capas/manglar`).then((r) => r.json());
  assert.strictEqual(capa.type, 'FeatureCollection');
  console.log('OK GET /hackaton/api/capas/manglar -> FeatureCollection');

  // 4. POST /api/geo/validar
  const geoIn = await fetch(`${BASE}/api/geo/validar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: 11.038, lon: -74.876, accuracy: 6 }),
  }).then((r) => r.json());
  assert.strictEqual(geoIn.ok, true);
  assert.strictEqual(geoIn.sector_cercano_id, 'mallorquin');
  console.log('OK POST /hackaton/api/geo/validar (Mallorquin) ->', geoIn.prioridad, geoIn.distancia_manglar_m, 'm');

  const geoOut = await fetch(`${BASE}/api/geo/validar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat: 4.711, lon: -74.072, accuracy: 10 }),
  }).then((r) => r.json());
  assert.strictEqual(geoOut.fuera_de_ecosistema, true);
  console.log('OK POST /hackaton/api/geo/validar (Bogota) ->', geoOut.prioridad);

  // 5. POST /api/reportes (contrato anidado + lote offline + idempotencia)
  const rad = 'RAD-MAL-20261127-' + String(Date.now()).slice(-3);
  const batch = await fetch(`${BASE}/api/reportes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      reportes: [
        {
          radicado_local: rad,
          fecha_hora_local: '2026-11-27T10:30:00-05:00',
          ubicacion: { latitud: 11.038055, longitud: -74.876041, precision_metros: 4.2 },
          categoria: 'tala',
          severidad: 'critica',
          descripcion: 'Corte con motosierra de 5 arboles de mangle rojo cerca del sendero',
          foto_base64: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsL',
          perfil_usuario: {
            tipo: 'colegio_prae',
            institucion: 'Colegio San Jose de Barranquilla',
            anonimo: false,
            contacto: 'docente@sanjose.edu.co',
          },
          esperar_ia: true,
        },
      ],
    }),
  }).then((r) => r.json());
  assert.strictEqual(batch.ok, true);
  assert.strictEqual(batch.procesados, 1);
  const id = batch.resultados[0].reporte.id;
  console.log('OK POST /hackaton/api/reportes -> id:', id, 'radicado:', rad, 'score:', batch.resultados[0].analisis_ia.score_confianza);

  // Idempotencia
  const dup = await fetch(`${BASE}/api/reportes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      radicado_local: rad,
      ubicacion: { latitud: 11.038055, longitud: -74.876041 },
      categoria: 'tala',
    }),
  }).then((r) => r.json());
  assert.strictEqual(dup.duplicado, true);
  console.log('OK Idempotencia offline -> duplicado=true');

  // 6. PATCH /api/reportes/[id]
  const patched = await fetch(`${BASE}/api/reportes/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ estado: 'en_inspeccion', notas_cra: 'Patrulla ambiental en camino' }),
  }).then((r) => r.json());
  assert.strictEqual(patched.reporte.estado_expediente, 'en_inspeccion');
  console.log('OK PATCH /hackaton/api/reportes/[id] -> en_inspeccion');

  // 7. GET /api/telemetria/actual
  const tel = await fetch(`${BASE}/api/telemetria/actual`).then((r) => r.json());
  assert.strictEqual(tel.ok, true);
  assert.strictEqual(tel.sectores.length, 4);
  console.log('OK GET /hackaton/api/telemetria/actual ->', tel.sectores[0].sector_id, tel.sectores[0].temperatura + 'C');

  // 8. Exportadores GeoJSON y CSV
  const gj = await fetch(`${BASE}/api/exportar/geojson`).then((r) => r.json());
  assert.strictEqual(gj.type, 'FeatureCollection');
  assert.ok(gj.features.length >= 1);
  const csv = await fetch(`${BASE}/api/exportar/csv`).then((r) => r.text());
  assert.ok(csv.includes('radicado_local,fecha_utc'));
  assert.ok(!csv.includes('docente@sanjose.edu.co'));
  console.log('OK GET /hackaton/api/exportar/geojson & /csv (sin datos privados)');

  // 9. Dashboard resumen
  const dash = await fetch(`${BASE}/api/dashboard/resumen`).then((r) => r.json());
  assert.strictEqual(dash.ok, true);
  console.log('OK GET /hackaton/api/dashboard/resumen -> total reportes:', dash.totales.reportes);

  console.log('\nTODAS LAS PRUEBAS NEXT.JS FULLSTACK API PASARON EXITOSAMENTE');
}

run().catch((err) => {
  console.error('FALLO EN PRUEBA:', err);
  process.exit(1);
});
