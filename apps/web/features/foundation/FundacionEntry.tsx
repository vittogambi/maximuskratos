'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FoundationApp } from '@/features/foundation/legacy/FoundationApp';
import { FoundationV4App } from './FoundationV4App';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { safeNextPath } from '@/lib/auth/auth-redirect';
import { getAccessToken } from '@/lib/auth/auth-storage';
import {
  invalidateFoundationAccessCache,
  peekFoundationAccess,
  readFoundationAccess,
} from '@/lib/foundation-access';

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
  const [token, setToken] = useState<string | null>(() => {
    const access = getAccessToken();
    const cached = peekFoundationAccess(access);
    return access && cached?.status === 'blocked' ? access : null;
  });
  const [mode, setMode] = useState<'loading' | 'wizard' | 'leaving' | 'mismatch' | 'error'>(() => {
    const access = getAccessToken();
    const cached = peekFoundationAccess(access);
    return access && cached?.status === 'blocked' ? 'wizard' : 'loading';
  });

  const goConfirmed = useCallback(() => {
    invalidateFoundationAccessCache();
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
      <main
        data-ready="0"
        data-mk-surface="member"
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--mk-canvas, #101113)',
          color: 'var(--color-text, #f3f0ea)',
        }}
      >
        <section
          role="alert"
          style={{
            width: 'min(440px, 100%)',
            display: 'grid',
            gap: 12,
            padding: 24,
            borderRadius: 18,
            background: 'var(--mk-surface, #17191c)',
            boxShadow: 'var(--mk-elev-1)',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 650 }}>
            {mode === 'mismatch' ? 'Esta copia no coincide con la API' : 'No pudimos comprobar tu acceso'}
          </h1>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: 'var(--color-text-secondary, #b8bac0)' }}>
            {mode === 'mismatch'
              ? 'El servidor local de Fundación no coincide con esta copia web.'
              : 'Hubo un problema de conexión al preparar tu rutina. Inténtalo de nuevo.'}
          </p>
          {mode === 'error' ? (
            <button
              type="button"
              onClick={() => setMode('loading')}
              style={{
                minHeight: 46,
                padding: '10px 16px',
                borderRadius: 12,
                border: 0,
                background: 'var(--color-action, #be202d)',
                color: '#fff',
                font: 'inherit',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reintentar
            </button>
          ) : null}
        </section>
      </main>
    );
  }

  if (mode !== 'wizard' || !token) {
    return (
      <main
        data-ready="0"
        data-mk-surface="member"
        aria-busy="true"
        aria-live="polite"
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          background: 'var(--mk-canvas, #0c0d10)',
          color: 'var(--color-text, #f3f0ea)',
        }}
      >
        <div style={{ display: 'grid', justifyItems: 'center', gap: 12 }}>
          <span className="auth-spinner" aria-hidden="true" />
          <p style={{ margin: 0, fontSize: 14, color: 'var(--color-text-secondary, #b8bac0)' }}>
            {mode === 'leaving' ? 'Abriendo tu semana…' : 'Preparando tu rutina…'}
          </p>
        </div>
      </main>
    );
  }

  const useLegacy = searchParams.get('legacy') === '1';

  if (useLegacy) {
    return <FoundationApp token={token} onConfirmed={goConfirmed} onContinue={goContinue} />;
  }

  return <FoundationV4App token={token} onConfirmed={goConfirmed} onContinue={goContinue} />;
}
