'use client';

import type { DeclaredResponseItem } from '@/lib/api';
import {
  isFivePointNumericScale,
  presentQuestionText,
  scalePointLabel,
} from '@/lib/declared-response-present';
import styles from './DeclaredAnswerRead.module.css';

const EXCEPTION_LABELS: Record<string, string> = {
  UNKNOWN: 'No sé',
  NOT_APPLICABLE: 'No aplica',
  DECLINED: 'No quiero responder',
};

type Props = {
  item: DeclaredResponseItem;
};

function formatDateEs(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).format(dt);
}

function recordMeta(item: DeclaredResponseItem): string | null {
  if (!item.answeredAt) return item.revision > 1 ? 'Respuesta actualizada' : null;
  const date = formatDateEs(item.answeredAt);
  return item.revision > 1 ? `Registrada el ${date}, actualizada` : `Registrada el ${date}`;
}

export function DeclaredAnswerRead({ item }: Props) {
  const scaleVal = isFivePointNumericScale(item);
  const presented = presentQuestionText(item.promptEs, scaleVal != null, item.sourceRef);
  const scaleLabel = scaleVal != null ? scalePointLabel(item, scaleVal) : null;
  const meta = recordMeta(item);
  const freeText = item.freeText?.trim() || null;
  const multi = item.selectedLabels.length > 1;
  const labeledPoints = item.options.filter((opt) => {
    const label = opt.label?.trim();
    return Boolean(label) && label !== String(opt.value);
  });
  const hasScaleMeaning =
    scaleVal != null &&
    (Boolean(presented.inlineAnchors) || labeledPoints.length > 0 || presented.question !== item.promptEs);

  return (
    <article className={styles.item}>
      <p className={styles.prompt}>{presented.question}</p>

      {item.exceptionKind ? (
        <p className={styles.exception}>{EXCEPTION_LABELS[item.exceptionKind] ?? item.exceptionKind}</p>
      ) : item.skipped ? (
        <p className={styles.exception}>Sin respuesta registrada</p>
      ) : scaleVal != null ? (
        <p className={styles.scaleValue}>
          <span className={styles.scaleNum}>{scaleVal}</span>
          <span className={styles.scaleOf}> de 5</span>
          {scaleLabel ? <span className={styles.scaleLabel}>{scaleLabel}</span> : null}
        </p>
      ) : item.selectedLabels.length > 0 ? (
        multi ? (
          <ul className={styles.choiceList}>
            {item.selectedLabels.map((label, index) => (
              <li key={`${item.questionId}-${index}`}>{label}</li>
            ))}
          </ul>
        ) : (
          <p className={styles.choice}>{item.selectedLabels[0]}</p>
        )
      ) : freeText ? null : (
        <p className={styles.exception}>Sin respuesta registrada</p>
      )}

      {freeText && !item.exceptionKind && !item.skipped ? (
        <p className={styles.quote}>{freeText}</p>
      ) : null}

      {hasScaleMeaning ? (
        <details className={styles.scaleMeaning}>
          <summary>Significado de la escala</summary>
          <div className={styles.scaleBody}>
            {presented.question !== item.promptEs ? (
              <p className={styles.originalPrompt}>{item.promptEs}</p>
            ) : presented.inlineAnchors ? (
              <p className={styles.anchors}>{presented.inlineAnchors}</p>
            ) : null}
            {labeledPoints.length > 0 ? (
              <ul className={styles.points}>
                {labeledPoints.map((opt) => (
                  <li key={opt.id}>
                    <span className={styles.pointValue}>{opt.value}</span>
                    <span>{opt.label}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {meta ? <p className={styles.meta}>{meta}</p> : null}
          </div>
        </details>
      ) : meta ? (
        <p className={styles.meta}>{meta}</p>
      ) : null}
    </article>
  );
}
