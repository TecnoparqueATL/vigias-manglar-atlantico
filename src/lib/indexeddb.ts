import type { ReporteCiudadano, TelemetriaSector } from './types';

const DB_NAME = 'manglar_atlantico_db';
const DB_VERSION = 1;
const STORE_REPORTES = 'reportes';
const STORE_CACHE = 'telemetria_cache';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB no soportado'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_REPORTES)) {
        const store = db.createObjectStore(STORE_REPORTES, { keyPath: 'local_id' });
        store.createIndex('sync_status', 'sync_status', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function guardarReporteLocal(reporte: ReporteCiudadano): Promise<ReporteCiudadano> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_REPORTES, 'readwrite');
    tx.objectStore(STORE_REPORTES).put(reporte);
    tx.oncomplete = () => resolve(reporte);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listarReportesLocales(): Promise<ReporteCiudadano[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REPORTES, 'readonly');
      const req = tx.objectStore(STORE_REPORTES).getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as ReporteCiudadano[];
        items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function contarReportesPendientes(): Promise<number> {
  const items = await listarReportesLocales();
  return items.filter((r) => r.sync_status === 'pendiente').length;
}

export async function sincronizarReportesPendientes(): Promise<number> {
  const items = await listarReportesLocales();
  const pendientes = items.filter((r) => r.sync_status === 'pendiente');
  if (pendientes.length === 0) return 0;

  let sincronizados = 0;
  for (const item of pendientes) {
    try {
      const payload = {
        client_uuid: item.local_id,
        radicado_local: item.local_id,
        fecha_hora_local: item.created_at,
        creado_offline_at: item.created_at,
        latitud: item.lat,
        longitud: item.lon,
        precision_gps: item.accuracy,
        categoria: item.tipo,
        tipo: item.tipo,
        descripcion: item.descripcion,
        foto_base64_o_path: item.foto_data_url || (item.fotos && item.fotos[0]) || null,
        fotos: item.fotos,
        video_data_url: item.video_data_url,
        audio_transcript: item.audio_transcript,
        perfil_actor: item.perfil,
        perfil_usuario: { tipo: item.perfil },
      };

      const res = await fetch('/hackaton/api/reportes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const resData = await res.json().catch(() => null);
        const remoteId = resData?.reporte?.id || resData?.id;
        await actualizarEstadoReporteLocal(item.local_id, {
          sync_status: 'sincronizado',
          remote_id: remoteId ? String(remoteId) : undefined,
        });
        sincronizados++;
      }
    } catch {
      // Si la red falla o se corta a mitad, se mantiene seguro en IndexedDB
    }
  }
  return sincronizados;
}

export async function actualizarEstadoReporteLocal(
  localId: string,
  patch: Partial<ReporteCiudadano>
): Promise<ReporteCiudadano | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_REPORTES, 'readwrite');
    const store = tx.objectStore(STORE_REPORTES);
    const getReq = store.get(localId);
    getReq.onsuccess = () => {
      const existing = getReq.result as ReporteCiudadano | undefined;
      if (!existing) return resolve(null);
      const updated = { ...existing, ...patch };
      store.put(updated);
      tx.oncomplete = () => resolve(updated);
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function guardarCacheTelemetria(key: string, data: TelemetriaSector): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readwrite');
    tx.objectStore(STORE_CACHE).put({
      key,
      data,
      updated_at: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function leerCacheTelemetria(
  key: string
): Promise<{ key: string; data: TelemetriaSector; updated_at: string } | null> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_CACHE, 'readonly');
    const req = tx.objectStore(STORE_CACHE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}
