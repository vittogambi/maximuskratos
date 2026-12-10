'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown } from 'lucide-react';
import type { HomeOccasion } from '@/lib/home-today';
import { territoryDisplayLabel } from '@/lib/territory-ui-copy';
import { Button, ButtonLink } from '@/components/ui/Button';
import styles from './TodayCommitmentWidget.module.css';

export interface TodayCommitmentWidgetProps {
  occasion: HomeOccasion;
  others: number;
  saving: boolean;
  error: string | null;
  onDone: () => void;
}

export function TodayCommitmentWidget({
  occasion,
  others,
  saving,
  error,
  onDone,
}: TodayCommitmentWidgetProps) {
  const territoryLabel = occasion.territory ? territoryDisplayLabel(occasion.territory) : null;
  const sameTitle = occasion.planTitle.trim().toLowerCase() === occasion.title.trim().toLowerCase();
  const [criterionOpen, setCriterionOpen] = useState(false);
  const criterionId = useId();

  return (
    <section className={styles.widget} aria-label="Acción de hoy">
      <p className={styles.meta}>
        <span className={styles.accent}>Pendiente</span>
        {territoryLabel ? <span>{territoryLabel}</span> : null}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 className={styles.title}>{occasion.title}</h2>
        {sameTitle ? null : <p className={styles.plan}>{occasion.planTitle}</p>}
      </div>

      <div className={styles.actions}>
        <Button variant="primary" loading={saving} loadingLabel="Guardando…" onClick={onDone}>
          <Check size={17} aria-hidden="true" />
          Marcar como hecha
        </Button>
        <ButtonLink variant="ghost" href={`/semana?dia=${occasion.day}&planId=${encodeURIComponent(occasion.planId)}`}>
          Ver en la semana
        </ButtonLink>
      </div>

      {occasion.doneWhen ? (
        <>
          <Button
            variant="ghost"
            tone="inherit"
            aria-expanded={criterionOpen}
            aria-controls={criterionId}
            onClick={() => setCriterionOpen((open) => !open)}
          >
            <span>{criterionOpen ? 'Cerrar' : 'Cómo darla por hecha'}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </Button>
          {criterionOpen ? (
            <p id={criterionId} className={styles.criterion}>
              {occasion.doneWhen}
            </p>
          ) : null}
        </>
      ) : null}

      {others > 0 ? (
        <p className={styles.others}>
          <Link className={styles.othersLink} href={`/semana?dia=${occasion.day}`}>
            {others === 1 ? 'Ver la otra de hoy' : `Ver las otras ${others} de hoy`}
          </Link>
        </p>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
