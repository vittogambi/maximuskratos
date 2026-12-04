'use client';

import { useEffect, useState } from 'react';
import { Download, Share } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import styles from './PwaInstallCard.module.css';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mq = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mq || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

export function PwaInstallCard() {
  const [installed, setInstalled] = useState(true);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuide, setIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }

    if (isStandaloneMode()) {
      setInstalled(true);
      return;
    }
    setInstalled(false);
    setIosGuide(isIosSafari());

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;
  if (!deferredPrompt && !iosGuide) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setDeferredPrompt(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="mk-pwa-install-title">
      <p className={styles.eyebrow}>App en tu teléfono</p>
      <h2 id="mk-pwa-install-title" className={styles.title}>
        Accede a MK desde tu pantalla de inicio
      </h2>
      {deferredPrompt ? (
        <>
          <p className={styles.body}>
            Instala Maximus Kratos como aplicación directa para abrir tu semana más rápido, sin pasar por pestañas del navegador.
          </p>
          <Button variant="secondary" loading={installing} onClick={() => void handleInstall()}>
            <Download size={16} aria-hidden="true" />
            Instalar en este dispositivo
          </Button>
        </>
      ) : (
        <p className={styles.body}>
          En Safari, pulsa el botón <Share size={14} className={styles.inlineIcon} aria-hidden="true" /> <strong>Compartir</strong> y elige <strong>Añadir a pantalla de inicio</strong>.
        </p>
      )}
    </section>
  );
}
