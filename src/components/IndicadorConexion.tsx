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
