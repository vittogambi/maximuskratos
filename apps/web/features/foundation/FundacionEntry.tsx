'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FoundationApp } from '@/features/foundation/legacy/FoundationApp';
import { FoundationV4App } from './FoundationV4App';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { safeNextPath } from '@/lib/auth/auth-redirect';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { readFoundationAccess } from '@/lib/foundation-access';

export function FundacionEntry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = safeNextPath(searchParams.get('next'));
  const next = rawNext ?? '/panel';
  const continueTo =
    next === '/fundacion' ||
    next.startsWith('/fundacion/') ||
    (next.startsWith('/bienvenida') && !next.includes('repaso=1'))
      ? '/panel'
      : next;
  const confirmedTarget =
    rawNext &&
    rawNext !== '/panel' &&
    rawNext !== '/fundacion' &&
    !rawNext.startsWith('/fundacion/') &&
    !rawNext.startsWith('/bienvenida')
      ? rawNext
      : '/semana';
  const { status } = useAuthSession();
  const [token, setToken] = useState<string | null>(null);
  const [mode, setMode] = useState<'loading' | 'wizard' | 'leaving' | 'mismatch' | 'error'>('loading');

  const goConfirmed = useCallback(() => {
    setMode('leaving');
    router.replace(confirmedTarget);
  }, [router, confirmedTarget]);

  const goContinue = useCallback(() => {
    setMode('leaving');
    router.replace(continueTo);
  }, [router, continueTo]);

  useEffect(() => {
    if (mode === 'wizard' || mode === 'leaving') return;
    if (status === 'loading') return;
    const access = getAccessToken();
    if (!access || status === 'guest') {
      router.replace(`/login?next=${encodeURIComponent('/fundacion')}`);
      return;
    }

    let cancelled = false;
    void readFoundationAccess(access)
      .then((result) => {
        if (cancelled) return;
        if (result.status === 'off') {
          router.replace(continueTo);
          return;
        }
        if (result.status === 'admin') {
          router.replace('/admin');
          return;
        }
        if (result.status === 'unauthenticated') {
          router.replace(`/login?next=${encodeURIComponent('/fundacion')}`);
          return;
        }
        if (result.status === 'mismatch') {
          setMode('mismatch');
          return;
        }
        if (result.status === 'error') {
          setMode('error');
          return;
        }
        if (result.allowed) {
          router.replace(continueTo);
          return;
        }
        setToken(access);
        setMode('wizard');
      })
      .catch(() => {
        if (cancelled) return;
        setMode('error');
      });

    return () => {
      cancelled = true;
    };
  }, [mode, status, router, continueTo]);

  if (mode === 'mismatch' || mode === 'error') {
    return (
      <main data-ready="0" style={{ minHeight: '100dvh', padding: 24 }}>
        <h1>{mode === 'mismatch' ? 'Esta copia no coincide con la API' : 'No se pudo comprobar el acceso'}</h1>
        <p>
          {mode === 'mismatch'
            ? 'El candidato web está encendido y el acceso de fundación no responde. No se abre el producto anterior.'
            : 'Fallo de red o de configuración. Vuelve a intentar.'}
        </p>
      </main>
    );
  }

  if (mode !== 'wizard' || !token) {
    return (
      <main data-ready="0" style={{ minHeight: '100dvh' }}>
        <p className="auth-loading" style={{ padding: 24 }}>
          Preparando tu fundación
        </p>
      </main>
    );
  }

  const useLegacy = searchParams.get('legacy') === '1';

  if (useLegacy) {
    return <FoundationApp token={token} onConfirmed={goConfirmed} onContinue={goContinue} />;
  }

  return <FoundationV4App token={token} onConfirmed={goConfirmed} onContinue={goContinue} />;
}
