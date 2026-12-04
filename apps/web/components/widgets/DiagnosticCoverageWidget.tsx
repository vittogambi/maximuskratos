'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { MetricValue } from '@/components/ui/MetricValue';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { StatusDot, type StatusDotTone } from '@/components/ui/StatusDot';
import styles from './DiagnosticCoverageWidget.module.css';

export interface DiagnosticCoverageWidgetProps {
  /** Real count of settled questions in this domain. */
  settled: number;
  /** Real count of required questions in this domain. */
  required: number;
  /** Real domain coverage percent (0..100), computed from settled/required. */
  percent: number;
  /** Raw state from domain payload ('EXPLORED' | 'PARTIAL' | 'NOT_STARTED' | undefined). */
  state?: string;
  /** Human-readable label from territoryCoverageLabel(state). */
  stateLabel: string;
  /** Optional continue action when not yet explored. */
  onContinue?: () => void;
  continueDisabled?: boolean;
  /** Exceptions link state. */
  exceptionsCount?: number;
  showExceptions?: boolean;
  exceptionsHref?: string;
}

function dotToneFor(state: string | undefined): StatusDotTone {
  if (state === 'EXPLORED') return 'success';
  if (state === 'PARTIAL') return 'gold';
  return 'muted';
}

/**
 * DiagnosticCoverageWidget — Honest exploration coverage for a single domain.
 *
 * Methodology contract:
 * 1. Represents: ratio of answered/settled diagnostic questions over required questions in an ámbito.
 * 2. Source: GET /journey/territory/:territory (`coverage.settled`, `coverage.required`, `coverage.state`).
 * 3. Unit & scale: questions (`settled / required`) and exploration coverage % (`0..100`).
 * 4. Denominator: real `required` question count from the active questionnaire catalog.
 * 5. Interpretation: higher % = more questions explored, NEVER higher personal performance or score.
 * 6. Limits / non-representation: does NOT represent mastery, health score, or diagnostic verdict.
 * 7. Missing denominator (`required <= 0`): suppresses ring & progressbar rather than fabricating 0%.
 */
export function DiagnosticCoverageWidget({
  settled,
  required,
  percent,
  state,
  stateLabel,
  onContinue,
  continueDisabled = false,
  exceptionsCount = 0,
  showExceptions = false,
  exceptionsHref,
}: DiagnosticCoverageWidgetProps) {
  const hasDenominator = required > 0;
  const explored = state === 'EXPLORED';
  const showActions = (!explored && Boolean(onContinue)) || (exceptionsCount > 0 && Boolean(exceptionsHref));

  return (
    <section className={styles.widget} aria-label="Preguntas del ámbito">
      <div className={styles.top}>
        <p className={styles.eyebrow}>Progreso de exploración</p>
        <span className={styles.statePill} data-state={state ?? 'NOT_STARTED'}>
          <StatusDot tone={dotToneFor(state)} />
          {stateLabel}
        </span>
      </div>

      <div className={styles.hero}>
        <div className={styles.metricBlock}>
          {hasDenominator ? (
            <MetricValue
              value={settled}
              denominator={required}
              context={`de ${required} preguntas respondidas`}
            />
          ) : (
            <p className={styles.caption}>Sin preguntas pendientes en este momento.</p>
          )}
        </div>

        {hasDenominator ? (
          <div
            role="progressbar"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${percent} por ciento de preguntas respondidas en este ámbito`}
          >
            <ProgressRing
              value={settled}
              max={required}
              size={64}
              strokeWidth={5}
            />
          </div>
        ) : null}
      </div>

      {showActions ? (
        <div className={styles.actions}>
          {!explored && onContinue ? (
            <Button variant="secondary" disabled={continueDisabled} onClick={onContinue}>
              Seguir respondiendo
            </Button>
          ) : null}
          {exceptionsCount > 0 && exceptionsHref ? (
            <Link href={exceptionsHref} className={styles.textLink} scroll={false}>
              {showExceptions
                ? 'Ocultar excepciones'
                : `Ver ${exceptionsCount} ${exceptionsCount === 1 ? 'excepción' : 'excepciones'}`}
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
