'use client';

import type { DesignView } from '@/lib/intervention-api';
import { weeksLabel } from '@/lib/plan-design';
import styles from './DesignStepContext.module.css';

type Props = {
  design: DesignView;
  showResult?: boolean;
  omitChange?: boolean;
};

export function DesignStepContext({ design, showResult = false, omitChange = false }: Props) {
  const { change, result } = design;
  const hasChange = !omitChange && Boolean(change.text?.trim());
  const hasWhy = Boolean(change.why?.trim());
  const hasResult = Boolean(
    showResult && result.saved && (result.soughtOutcome?.trim() || result.criterion?.trim()),
  );

  if (!hasChange && !hasWhy && !hasResult) return null;

  return (
    <details className={styles.fold}>
      <summary className={styles.summary}>
        <span>{omitChange ? 'Detalles adicionales' : 'Resumen de tu plan'}</span>
      </summary>
      <div className={styles.body}>
        {hasChange ? (
          <div className={styles.item}>
            <p className={styles.label}>Cambio elegido</p>
            <p className={styles.value}>{change.text}</p>
          </div>
        ) : null}
        {hasWhy ? (
          <div className={styles.item}>
            <p className={styles.label}>Por qué importa</p>
            <p className={styles.muted}>{change.why}</p>
          </div>
        ) : null}
        {hasResult ? (
          <div className={styles.item}>
            <p className={styles.label}>{result.mode === 'EXPLORATION' ? 'Aprendizaje' : 'Objetivo'}</p>
            {result.soughtOutcome ? <p className={styles.value}>{result.soughtOutcome}</p> : null}
            {result.criterion ? <p className={styles.muted}>{result.criterion}</p> : null}
            <p className={styles.muted}>Revisión en {weeksLabel(result.horizonWeeks)}</p>
          </div>
        ) : null}
      </div>
    </details>
  );
}
