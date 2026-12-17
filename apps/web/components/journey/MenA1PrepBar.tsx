'use client';

import { useEffect, useState } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { getAccessToken } from '@/lib/auth/auth-storage';
import { fetchMenA1WeekPrep, type MenA1WeekPrepView } from '@/lib/intervention-api';
import styles from './MenA1PrepBar.module.css';

const PREP_COPY: Record<string, { label: string; cta: string }> = {
  EMPTY: { label: 'Prioridades de esta semana', cta: 'Preparar' },
  DRAFT: { label: 'Continúa tu preparación', cta: 'Continuar borrador' },
  CONFIRMED: { label: 'Prioridades acordadas', cta: 'Ver prioridades acordadas' },
  FROZEN: { label: 'Semana cerrada', cta: 'Ver preparación' },
};

export function MenA1PrepBar({ territory, planId, weekStart, planTitle }: { territory: string; planId: string; weekStart: string; planTitle?: string }) {
  const [prep, setPrep] = useState<MenA1WeekPrepView | null>(null);

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return;
    void fetchMenA1WeekPrep(token, territory, planId, weekStart)
      .then(setPrep)
      .catch(() => setPrep(null));
  }, [territory, planId, weekStart]);

  if (!prep || prep.weekClosed) return null;

  const copy = PREP_COPY[prep.status] ?? { label: 'Preparación', cta: 'Ver preparación' };
  const href = `/planes/${planId}/preparar?territorio=${encodeURIComponent(territory)}&weekStart=${encodeURIComponent(weekStart)}`;

  return (
    <section className={styles.prep} aria-label="Preparación de la semana">
      {planTitle ? <p className={styles.plan}>{planTitle}</p> : null}
      <div className={styles.row}>
        <p className={styles.text}>{copy.label}</p>
        <ButtonLink variant="ghost" href={href}>
          {copy.cta}
          <span aria-hidden> →</span>
        </ButtonLink>
      </div>
    </section>
  );
}
