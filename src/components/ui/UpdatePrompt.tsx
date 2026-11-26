'use client';

import React, { useState, useEffect } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

export function UpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) {
      return;
    }

    const serviceWorker = navigator.serviceWorker;
    const swPath = `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/sw.js`;
    let hasController = Boolean(serviceWorker.controller);
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    let installingWorker: ServiceWorker | null = null;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const handleControllerChange = () => {
      if (!serviceWorker.controller) return;
      if (hasController) window.location.reload();
      hasController = true;
    };
    const showWaitingWorker = () => {
      if (serviceWorker.controller) {
        const waiting = registration?.waiting ?? (installingWorker?.state === 'installed' ? installingWorker : null);
        if (waiting) setWaitingWorker(waiting);
      }
    };
    const onUpdateFound = () => {
      installingWorker?.removeEventListener('statechange', showWaitingWorker);
      installingWorker = registration?.installing ?? null;
      installingWorker?.addEventListener('statechange', showWaitingWorker);
    };
    const checkForUpdate = () => registration?.update().catch(() => {});
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') checkForUpdate();
    };

    serviceWorker.addEventListener('controllerchange', handleControllerChange);
    serviceWorker.register(swPath, { updateViaCache: 'none' }).then(reg => {
      if (disposed) return;
      registration = reg;
      registration.addEventListener('updatefound', onUpdateFound);
      onUpdateFound();
      showWaitingWorker();
      intervalId = setInterval(checkForUpdate, 5 * 60 * 1000);
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }).catch((err) => {
      console.warn('SW registration warning:', err);
    });

    return () => {
      disposed = true;
      clearInterval(intervalId);
      installingWorker?.removeEventListener('statechange', showWaitingWorker);
      registration?.removeEventListener('updatefound', onUpdateFound);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  const handleUpdate = () => {
    if (!waitingWorker) return;
    setIsUpdating(true);
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  if (!waitingWorker || dismissed) {
    return null;
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="fixed bottom-20 left-3.5 right-3.5 max-w-[390px] mx-auto z-50 pointer-events-auto select-none animate-in fade-in slide-in-from-bottom-5 duration-300"
    >
      <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-950/95 backdrop-blur-2xl border border-blue-400/40 shadow-[0_16px_40px_rgba(0,0,0,0.85),0_0_24px_rgba(59,130,246,0.25)] ring-1 ring-blue-500/20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
            <Sparkles size={16} className="animate-pulse" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-bold text-white tracking-tight truncate">
              Dostępna nowa wersja!
            </span>
            <span className="text-[10px] text-zinc-400 truncate">
              Kliknij, aby zaktualizować aplikację
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleUpdate}
            disabled={isUpdating}
            className="px-3.5 py-1.5 rounded-xl bg-blue-500 hover:bg-blue-400 active:scale-95 text-white font-bold text-xs shadow-lg shadow-blue-500/30 flex items-center gap-1.5 transition-all disabled:opacity-60"
          >
            <RefreshCw size={12} className={isUpdating ? 'animate-spin' : ''} />
            <span>{isUpdating ? 'Wgrywam...' : 'Aktualizuj'}</span>
          </button>

          <button
            onClick={() => setDismissed(true)}
            className="w-7 h-7 rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 text-zinc-400 hover:text-white flex items-center justify-center transition-all"
            aria-label="Zamknij powiadomienie"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
