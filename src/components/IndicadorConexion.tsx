'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { contarReportesPendientes, sincronizarReportesPendientes } from '@/lib/indexeddb';

interface IndicadorConexionProps {
  pendingCount?: number;
  onSync?: () => Promise<unknown>;
  onSyncComplete?: () => Promise<unknown>;
  onNotify?: (msg: string, variant?: 'ok' | 'warn' | 'err') => void;
}

export default function IndicadorConexion({
  pendingCount: propPendingCount,
  onSync,
  onSyncComplete,
  onNotify,
}: IndicadorConexionProps) {
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [internalPending, setInternalPending] = useState(0);

  const pendingCount = propPendingCount !== undefined ? propPendingCount : internalPending;

  const checkPending = async () => {
    try {
      const count = await contarReportesPendientes();
      setInternalPending(count);
    } catch {
      // IndexedDB fallback
    }
  };

  useEffect(() => {
    setOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    checkPending();

    const doSync = async () => {
      setOnline(true);
      try {
        if (onSync) {
          await onSync();
        } else {
          await sincronizarReportesPendientes();
        }
        await checkPending();
        onSyncComplete?.();
        onNotify?.('Conexión reestablecida: reportes sincronizados', 'ok');
      } catch {
        // Fallback
      }
    };

    const goOnline = () => {
      doSync();
    };

    const goOffline = () => setOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    const interval = setInterval(checkPending, 8000);

    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      clearInterval(interval);
    };
  }, [onSync, onSyncComplete, onNotify]);

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      if (onSync) {
        await onSync();
      } else {
        await sincronizarReportesPendientes();
      }
      await checkPending();
      await onSyncComplete?.();
      onNotify?.('Sincronización completada', 'ok');
    } catch {
      onNotify?.('Error al sincronizar con el servidor', 'err');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold border transition ${
          online
            ? 'bg-[#163a2c] text-[#3ccbbe] border-[#3ccbbe]/40'
            : 'bg-[#3a2f17] text-[#f2b84b] border-[#f2b84b]/40'
        }`}
      >
        {online ? (
          <Wifi className="w-3.5 h-3.5" strokeWidth={2} />
        ) : (
          <WifiOff className="w-3.5 h-3.5" strokeWidth={2} />
        )}
        <span>{online ? 'En línea' : 'Sin red'}</span>
      </span>

      {pendingCount > 0 && (
        <button
          type="button"
          onClick={handleManualSync}
          disabled={syncing}
          className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 text-[#eef6f3] border border-white/20 rounded-xl px-2.5 py-1 text-[11px] sm:text-xs font-bold transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={2} />
          <span>Sync ({pendingCount})</span>
        </button>
      )}
    </div>
  );
}
