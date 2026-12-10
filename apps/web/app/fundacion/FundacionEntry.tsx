'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FoundationApp } from '@/app/prototipos/vida/FoundationApp';
import { useAuthSession } from '@/components/auth-session-provider';
import { safeNextPath } from '@/lib/auth-redirect';
import { getAccessToken } from '@/lib/auth-storage';
import { readFoundationAccess } from '@/lib/foundation-access';

export function FundacionEntry() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next')) ?? '/panel';
  const continueTo = next === '/fundacion' || next.startsWith('/fundacion/') ? '/panel' : next;
  const { status } = useAuthSession();
  const [token, setToken] = useState<string | null>(null);
  const [mode, setMode] = useState<'loading' | 'wizard' | 'leaving'>('loading');

  const goConfirmed = useCallback(() => {
    setMode('leaving');
    router.replace('/vida');
  }, [router]);

  const goContinue = useCallback(() => {
    setMode('leaving');
    router.replace(continueTo);
  }, [router, continueTo]);

  useEffect(() => {
    if (mode === 'wizard' || mode === 'leaving') return;
    const access = getAccessToken();
    if (!access) {
      if (status === 'guest') {
        router.replace(`/login?next=${encodeURIComponent('/fundacion')}`);
      }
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
        if (result.allowed) {
          router.replace(continueTo);
          return;
        }
        setToken(access);
        setMode('wizard');
      })
      .catch(() => {
        if (cancelled) return;
        setToken(access);
        setMode('wizard');
      });

    return () => {
      cancelled = true;
    };
  }, [mode, status, router, continueTo]);

  if (mode !== 'wizard' || !token) {
    return (
      <main data-ready="0" style={{ minHeight: '100dvh' }}>
        <p className="auth-loading" style={{ padding: 24 }}>
          Preparando tu fundación
        </p>
      </main>
    );
  }

  return <FoundationApp token={token} onConfirmed={goConfirmed} onContinue={goContinue} />;
}
