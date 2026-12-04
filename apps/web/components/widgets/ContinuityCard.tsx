'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import type { ContinuityReading } from '@/lib/journey-api';
import styles from './ContinuityCard.module.css';

export type ContinuityCardProps = {
  reading: ContinuityReading;
  dismissing?: boolean;
  onDismiss?: (stableKey: string, expiresDigest: string) => void;
  onPostpone?: (stableKey: string, expiresDigest: string) => void;
};

export function ContinuityCard({ reading, dismissing = false, onDismiss, onPostpone }: ContinuityCardProps) {
  const primary = reading.primary;
  if (!primary || primary.level === 'NONE') return null;

  const primaryAction = primary.actions.find((a) => a.kind === 'primary') ?? primary.actions[0];
  const secondaryAction = primary.actions.find((a) => a.kind === 'secondary');
  const isWarn = primary.level === 'WARN';

  return (
    <section
      className={`${styles.card} ${isWarn ? styles.cardWarn : ''}`}
      aria-labelledby="mk-continuity-title"
    >
      <div className={styles.header}>
        <p className={`${styles.eyebrow} ${isWarn ? styles.eyebrowWarn : ''}`}>
          {primary.eyebrow}
        </p>
        <h2 id="mk-continuity-title" className={styles.title}>
          {primary.title}
        </h2>
        <p className={styles.because}>{primary.because}</p>
      </div>

      {primary.refs.length > 0 || primary.alternatives.length > 0 ? (
        <details className={styles.evidence}>
          <summary className={styles.evidenceSummary}>Ver motivo y alternativas</summary>
          <div className={styles.evidenceBody}>
            {primary.alternatives.length > 0 ? (
              <p className={styles.meta}>
                Alternativas: {primary.alternatives.join(', ')}.
              </p>
            ) : null}
            <p className={styles.meta}>
              Regla: {primary.rule}. Vigencia: {primary.expiresWhen}
            </p>
          </div>
        </details>
      ) : null}

      <div className={styles.actions}>
        {primaryAction ? (
          <ButtonLink variant={isWarn ? 'primary' : 'secondary'} href={primaryAction.href}>
            {primaryAction.label}
          </ButtonLink>
        ) : null}
        {secondaryAction ? (
          <ButtonLink variant="ghost" href={secondaryAction.href}>
            {secondaryAction.label}
          </ButtonLink>
        ) : null}
      </div>

      {primary.dismissible && (onPostpone || onDismiss) ? (
        <div className={styles.deferRow}>
          {onPostpone ? (
            <Button
              variant="ghost"
              disabled={dismissing}
              onClick={() => onPostpone(primary.id, primary.expiresDigest)}
            >
              Posponer 3 días
            </Button>
          ) : null}
          {onDismiss ? (
            <Button
              variant="ghost"
              disabled={dismissing}
              onClick={() => onDismiss(primary.id, primary.expiresDigest)}
            >
              Mantener como está
            </Button>
          ) : null}
        </div>
      ) : null}

      {reading.secondary.length > 0 ? (
        <div className={styles.secondaryList} aria-label="Otras situaciones relevantes">
          {reading.secondary.slice(0, 2).map((item) => (
            <Link key={item.id} href={item.href} className={styles.secondaryLink}>
              <span>{item.title}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
