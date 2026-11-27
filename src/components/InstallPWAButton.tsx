'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPWAButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua);
    setIsIos(ios);

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (isStandalone) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else if (isIos) {
      setShowIosTip((prev) => !prev);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={handleInstall}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--cienaga)]/25 hover:bg-[var(--cienaga)]/40 text-white border border-[var(--cienaga)]/50 text-[11px] font-bold transition cursor-pointer"
        title="Instalar Vigía Manglar en tu celular"
      >
        <Download className="w-3.5 h-3.5 text-[var(--cienaga)]" />
        <span className="hidden sm:inline">Instalar App</span>
        <span className="sm:hidden">Instalar</span>
      </button>

      {showIosTip && isIos && (
        <div className="absolute right-0 top-10 z-50 w-64 bg-slate-900 text-white border border-white/20 rounded-xl p-3 text-xs shadow-2xl space-y-1.5">
          <div className="flex items-center justify-between font-bold">
            <span>Instalar en iPhone / iPad</span>
            <button type="button" onClick={() => setShowIosTip(false)} className="text-white/60">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-white/80 leading-relaxed">
            Toca el botón <Share className="w-3.5 h-3.5 inline mx-0.5 text-cyan-400" />{' '}
            <b>Compartir</b> en Safari y elige <b>“Añadir a pantalla de inicio”</b>.
          </p>
        </div>
      )}
    </div>
  );
}
