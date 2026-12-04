'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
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

/**
 * Single unambiguous action control (eliminates duplicate checkbox + primary CTA).
 * Shows real completion criterion before the user registers the occasion.
 */
export function TodayCommitmentWidget({
  occasion,
  others,
  saving,
  error,
  onDone,
}: TodayCommitmentWidgetProps) {
  const territoryLabel = occasion.territory ? territoryDisplayLabel(occasion.territory) : null;
  const sameTitle = occasion.planTitle.trim().toLowerCase() === occasion.title.trim().toLowerCase();
  const kindLabel = occasion.flexible
    ? 'Acción flexible, pendiente de registro'
    : 'Acción programada, pendiente de registro';

  return (
    <section className={styles.widget} aria-label="Acción de hoy">
      <p className={styles.meta}>
        <span className={styles.accent}>{kindLabel}</span>
        {territoryLabel ? <span>{territoryLabel}</span> : null}
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <h2 className={styles.title}>{occasion.title}</h2>
        {sameTitle ? null : <p className={styles.plan}>{occasion.planTitle}</p>}
      </div>

      {occasion.doneWhen ? (
        <p className={styles.criterion}>
          <span className={styles.criterionLabel}>La darás por hecha cuando</span>
          {occasion.doneWhen}
        </p>
      ) : null}

      <div className={styles.actions}>
        <Button variant="primary" loading={saving} loadingLabel="Guardando…" onClick={onDone}>
          <Check size={17} aria-hidden="true" />
          Marcar como hecha
        </Button>
        <ButtonLink variant="ghost" href={`/semana?dia=${occasion.day}&planId=${encodeURIComponent(occasion.planId)}`}>
          Ver semana
        </ButtonLink>
      </div>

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
