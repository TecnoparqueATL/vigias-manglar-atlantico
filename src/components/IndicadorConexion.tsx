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
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
          online
            ? 'bg-[#163a2c] text-[#3ccbbe] border-[#3ccbbe]/40'
            : 'bg-[#3a2f17] text-[#f2b84b] border-[#f2b84b]/40'
        }`}
      >
        {online ? (
          <Wifi className="w-4 h-4" strokeWidth={2} />
        ) : (
          <WifiOff className="w-4 h-4" strokeWidth={2} />
        )}
        {online ? 'En línea' : 'Sin internet'}
      </span>

      <button
        type="button"
        onClick={handleManualSync}
        disabled={syncing}
        className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-[#eef6f3] border border-white/20 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-60"
      >
        <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} strokeWidth={2} />
        Sincronizar ({pendingCount})
      </button>
    </div>
  );
}
