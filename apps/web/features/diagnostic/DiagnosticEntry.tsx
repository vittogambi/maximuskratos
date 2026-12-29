'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuthSession } from '@/features/auth/auth-session-provider';
import { apiDiagnosticStart, apiDiagnosticState } from '@/lib/api';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { routeDiagnosticFromState, settleModuleOutro } from '@/lib/diagnostic-continue';
import { QuestionnaireLoad } from './QuestionnaireLoad';
import read from './QuestionnaireRead.module.css';

/**
 * Entry point: starts or resumes the diagnostic session and redirects
 * to the correct route based on current state.
 */
export function DiagnosticEntry() {
  const router = useRouter();
  const { status } = useAuthSession();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'guest') {
      router.replace('/login');
      return;
    }

    const token = getAccessToken();

    if (status === 'loading' && !token) return;

    if (!token) {
      router.replace('/login');
      return;
    }

    let cancelled = false;

    const params = new URLSearchParams(window.location.search);
    const general = params.get('alcance') === 'general';
    const moduleSlug = params.get('modulo')?.trim() || null;
    apiDiagnosticStart(token, { general })
      .then(async (state) => {
        if (cancelled) return;
        let settled = await settleModuleOutro(token, state, { personalDepthOnly: general });
        if (cancelled) return;
        if (general && moduleSlug) {
          settled = await apiDiagnosticState(token, { module: moduleSlug });
        }
        if (cancelled) return;
        routeDiagnosticFromState(settled, router, 'replace');
      })
      .catch(() => {
        if (cancelled) return;
        setError('No pudimos abrir el cuestionario. Inténtalo nuevamente.');
      });

    return () => {
      cancelled = true;
    };
  }, [status, router]);

  return (
    <main>
      {error ? <p className={read.error} role="alert">{error}</p> : <QuestionnaireLoad />}
    </main>
  );
}
