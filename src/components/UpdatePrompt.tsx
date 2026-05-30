import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ExternalLink, RefreshCw, X } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { APP_VERSION_CODE, PLAY_STORE_URL } from '../lib/appVersion';

export default function UpdatePrompt() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [reloadAvailable, setReloadAvailable] = useState(false);
  const [storeUpdate, setStoreUpdate] = useState<{ message: string; url: string } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'app_config', 'mobile'), snap => {
      const data = snap.data();
      const latestAndroidVersionCode = Number(data?.latestAndroidVersionCode || 0);
      const playStoreUrl = String(data?.playStoreUrl || PLAY_STORE_URL);
      const platform = Capacitor.getPlatform();
      const isAndroid = platform === 'android' || /Android/i.test(navigator.userAgent);

      if (isAndroid && latestAndroidVersionCode > APP_VERSION_CODE) {
        setStoreUpdate({
          message: String(data?.updateMessage || 'Há uma nova versão do MotoFlash disponível na Play Store.'),
          url: playStoreUrl,
        });
        setDismissed(false);
      } else {
        setStoreUpdate(null);
      }
    }, (error) => {
      console.warn('Erro ao verificar atualização do app:', error);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let reloading = false;
    let updateInterval: number | null = null;

    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      setReloadAvailable(true);
      setDismissed(false);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'SW_ACTIVATED') {
        setReloadAvailable(true);
        setDismissed(false);
      }
    };

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    navigator.serviceWorker.addEventListener('message', onMessage);

    navigator.serviceWorker.register('/sw.js').then((registration) => {
      if (registration.waiting && navigator.serviceWorker.controller) {
        setWaitingWorker(registration.waiting);
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;

        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(newWorker);
            setDismissed(false);
          }
        });
      });

      registration.update().catch(() => {});
      updateInterval = window.setInterval(() => {
        registration.update().catch(() => {});
      }, 60 * 1000);
    }).catch((error) => {
      console.warn('Erro ao registrar atualizacao do app:', error);
    });

    return () => {
      if (updateInterval) window.clearInterval(updateInterval);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker.removeEventListener('message', onMessage);
    };
  }, []);

  const applyUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      setReloadAvailable(true);
      setDismissed(false);
      return;
    }
    window.location.reload();
  };

  const reloadNow = () => {
    window.location.reload();
  };

  const openStore = () => {
    window.open(storeUpdate?.url || PLAY_STORE_URL, '_blank');
  };

  const visible = Boolean((waitingWorker || reloadAvailable || storeUpdate) && !dismissed);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          className="absolute left-4 right-4 bottom-5 z-[240] bg-zinc-900 border border-yellow-400/30 rounded-[1.5rem] p-4 shadow-2xl shadow-black/40"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black text-zinc-100">Atualização disponível</p>
              <p className="text-xs text-zinc-500 mt-1">
                {storeUpdate?.message || 'Nova versão disponível, clique para recarregar.'}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(waitingWorker || reloadAvailable) && (
                  <button
                    onClick={reloadAvailable ? reloadNow : applyUpdate}
                    className="px-4 py-3 rounded-2xl bg-yellow-400 text-zinc-950 text-xs font-black uppercase tracking-widest"
                  >
                    {reloadAvailable ? 'Recarregar agora' : 'Atualizar agora'}
                  </button>
                )}
                {storeUpdate && (
                  <button
                    onClick={openStore}
                    className="px-4 py-3 rounded-2xl bg-zinc-800 text-zinc-100 text-xs font-black uppercase tracking-widest flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Play Store
                  </button>
                )}
              </div>
            </div>
            <button
              onClick={() => setDismissed(true)}
              className="p-2 text-zinc-500 hover:text-zinc-200"
              aria-label="Fechar aviso de atualização"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
