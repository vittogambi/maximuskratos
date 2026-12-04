'use client';

import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/StatusDot';
import styles from './ReviewSummaryWidget.module.css';

export interface ReviewSummaryEntry {
  label: string;
  value: string;
}

export interface ReviewSummaryWidgetProps {
  /** Primary observation / decision facts (e.g. Resultado, Próxima semana). */
  decisions: ReviewSummaryEntry[];
  /** Personal written reflections rendered in Noto Serif (e.g. Qué pudiste hacer, Qué quieres ajustar). */
  reflections: ReviewSummaryEntry[];
  /** Optional edit handler for reopening the review form. */
  onEdit?: () => void;
  /** Optional footer action (e.g. Volver a Semana). */
  footer?: ReactNode;
}

/**
 * ReviewSummaryWidget — Editorial summary for a saved weekly or organization review.
 * Separates structured decisions from personal reflections in Noto Serif without
 * adding fake scores or invented historical comparisons.
 */
export function ReviewSummaryWidget({
  decisions,
  reflections,
  onEdit,
  footer,
}: ReviewSummaryWidgetProps) {
  return (
    <section className={styles.widget} aria-label="Revisión guardada">
      <div className={styles.header}>
        <div className={styles.eyebrowRow}>
          <StatusDot tone="success" />
          <p className={styles.eyebrow}>Revisión guardada</p>
        </div>
        {onEdit ? (
          <Button variant="secondary" onClick={onEdit}>
            Editar revisión
          </Button>
        ) : null}
      </div>

      {decisions.length > 0 ? (
        <div className={styles.decisions}>
          {decisions.map((item) => (
            <div key={item.label} className={styles.decisionTile}>
              <p className={styles.label}>{item.label}</p>
              <p className={styles.decisionValue}>{item.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {reflections.length > 0 ? (
        <div className={styles.reflections}>
          {reflections.map((item) => (
            <div key={item.label} className={styles.reflection}>
              <p className={styles.label}>{item.label}</p>
              <p className={styles.editorialBody}>{item.value}</p>
            </div>
          ))}
        </div>
      ) : null}

      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </section>
  );
}
