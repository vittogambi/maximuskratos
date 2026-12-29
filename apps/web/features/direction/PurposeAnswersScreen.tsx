'use client';

import { ChevronLeft } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchDirectionOverview, type DirectionOverview } from '@/lib/journey-api';
import { MemberLoading, MemberNote } from '@/components/member/MemberState';
import { cn } from '@/lib/utils/cn';
import { PurposeEvidence } from './PurposeEvidence';
import { PurposeIkigaiCross } from './PurposeIkigaiCross';
import styles from './Direction.module.css';

/** Visión, Valores and IKIGAI as answered in the questionnaire, and the IKIGAI cross the person can work on. */
export function PurposeAnswersScreen() {
  const [overview, setOverview] = useState<DirectionOverview | null>(null);
  const [error, setError] = useState<{ message: string; retry: boolean } | null>(null);

  const load = useCallback(() => {
    const token = getAccessToken();
    if (!token) {
      setError({ message: 'Inicia sesión para ver tus respuestas.', retry: false });
      return;
    }
    setError(null);
    fetchDirectionOverview(token)
      .then(setOverview)
      .catch(() => setError({ message: 'No pudimos cargar tus respuestas. Inténtalo nuevamente.', retry: true }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const ikigai = overview?.evidence.find((row) => row.id === 'ikigai');
  const hasAnswers = overview?.evidence.some((row) => row.answered > 0) ?? false;

  return (
    <div className={cn('mk-m-page mk-dir-page', styles.page)}>
      <div className={styles.back}>
        <ButtonLink variant="ghost" href="/proposito">
          <ChevronLeft size={18} aria-hidden="true" />
          Volver a tu dirección
        </ButtonLink>
      </div>
      <header className={cn('mk-dir-page__header', styles.pageHeader)}>
        <p className={styles.goldEyebrow}>Mi dirección</p>
        <h1 className={styles.heroTitle}>Lo que ya respondiste</h1>
        <p className={styles.heroSubtitle}>
          {hasAnswers
            ? 'Visión, Valores e IKIGAI, tal como los escribiste en el cuestionario. Sin puntajes ni interpretaciones. Toca cada parte para verla.'
            : 'Todavía no respondiste Visión, Valores ni IKIGAI en el cuestionario.'}
        </p>
      </header>
      {error ? (
        <MemberNote tone="error" actions={error.retry ? <Button variant="primary" onClick={load}>Reintentar</Button> : null}>
          <p>{error.message}</p>
        </MemberNote>
      ) : null}
      {!overview && !error ? <MemberLoading label="Cargando tus respuestas" lines={2} /> : null}
      {overview && hasAnswers ? <PurposeEvidence sections={overview.evidence} /> : null}
      {ikigai && ikigai.answered > 0 ? <PurposeIkigaiCross /> : null}
      {overview ? (
        <div className={styles.footerActions}>
          {!hasAnswers ? (
            <ButtonLink variant="primary" size="lg" href="/explorar/profundizar">
              Responder en el cuestionario
            </ButtonLink>
          ) : (
            <ButtonLink variant="secondary" size="lg" href="/disenar">
              Diseñar un cambio
            </ButtonLink>
          )}
          <ButtonLink variant="ghost" href="/proposito">
            Ir a mi dirección
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
