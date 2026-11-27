'use client';

import { useEffect, useState } from 'react';
import { RefreshCw, Wifi, WifiOff } from 'lucide-react';

interface IndicadorConexionProps {
  pendingCount: number;
  onSync: () => Promise<void>;
}

export default function IndicadorConexion({ pendingCount, onSync }: IndicadorConexionProps) {
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    setOnline(navigator.onLine);
    const goOnline = () => {
      setOnline(true);
      onSync();
    };
    const goOffline = () => setOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [onSync]);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await onSync();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${
          online
            ? 'bg-emerald-950/60 text-emerald-300 border-emerald-500/40'
            : 'bg-amber-950/70 text-amber-300 border-amber-500/40'
        }`}
      >
        {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
        {online ? 'En línea' : 'Modo Offline'}
      </span>

      <button
        type="button"
        onClick={handleManualSync}
        disabled={syncing}
        className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer disabled:opacity-60"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
        Sincronizar ({pendingCount})
      </button>
    </div>
  );
}
