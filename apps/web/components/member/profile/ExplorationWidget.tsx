'use client';

import { ProgressRing } from '@/components/ui/ProgressRing';
import { ButtonLink } from '@/components/ui/Button';
import styles from './ExplorationWidget.module.css';

export type ExplorationWidgetProps = {
  settled: number;
  required: number;
  exceptions: number;
  ctaLabel?: string;
  ctaHref?: string | null;
  ctaVariant?: 'primary' | 'secondary';
};

export function ExplorationWidget({
  settled,
  required,
  exceptions,
  ctaLabel,
  ctaHref,
  ctaVariant = 'primary',
}: ExplorationWidgetProps) {
  if (!Number.isFinite(required) || required <= 0) return null;

  const caption =
    exceptions > 0
      ? `Preguntas con registro (${exceptions} con excepción)`
      : 'Preguntas con registro';

  return (
    <section className={styles.card} aria-label="Exploración de ámbitos">
      <div className={styles.top}>
        <div className={styles.ringWrap}>
          <ProgressRing
            value={settled}
            max={required}
            size={84}
            strokeWidth={6}
            label={`${settled} de ${required} preguntas con registro`}
          />
        </div>
        <div className={styles.meta}>
          <span className={styles.eyebrow}>Exploración de ámbitos</span>
          <div className={styles.figureRow}>
            <strong className={styles.value}>{settled}</strong>
            <span className={styles.denom}>/ {required}</span>
          </div>
          <span className={styles.caption}>{caption}</span>
        </div>
      </div>
      {ctaLabel && ctaHref ? (
        <div className={styles.ctaWrap}>
          <ButtonLink variant={ctaVariant} size="lg" block href={ctaHref}>
            {ctaLabel}
          </ButtonLink>
        </div>
      ) : null}
    </section>
  );
}
