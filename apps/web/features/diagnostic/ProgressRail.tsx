'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils/cn';
import styles from './ProgressRail.module.css';

/** Local presentation of the global completion value. Does not change how it is calculated. */
export function presentProgress(pct: number): { width: number; text: string; amount: string } {
  if (!Number.isFinite(pct) || pct <= 0) return { width: 0, text: 'Progreso total: 0 %', amount: '0 %' };
  if (pct >= 100) return { width: 100, text: 'Progreso total: 100 %', amount: '100 %' };
  const width = Math.min(100, Math.max(0, pct));
  let shown = Math.round(pct * 10) / 10;
  if (shown < 0.1) shown = 0.1;
  if (shown > 99.9) shown = 99.9;
  const amount = `${shown.toFixed(1).replace('.', ',')} %`;
  return { width, text: `Progreso total: ${amount}`, amount };
}

/** Name of the pass from the section id. Unknown sections stay with the general name. */
export function questionnaireStageLabel(slug: string | null | undefined): string {
  if (slug?.startsWith('e-aud')) return 'Auditoría inicial';
  if (slug?.startsWith('f-rad')) return 'Radiografía';
  if (slug?.startsWith('e-per')) return 'Perfil';
  return 'Cuestionario inicial';
}

type Props = {
  pct: number;
  questionIndex?: number | null;
  questionTotal?: number | null;
  answeredCount?: number | null;
  moduleTitle?: string | null;
  /** Short name of this pass, shown with the exit action. */
  contextLabel?: string | null;
  /** default = in-question; outro = module just finished */
  variant?: 'default' | 'outro';
  exitLabel?: string | null;
  exitDisabled?: boolean;
  onExit?: () => void;
  /** Replaces the percent on screens that already state their own context, such as a module intro. */
  aside?: string | null;
  back?: { onClick: () => void; disabled?: boolean } | null;
  fillColor?: string | null;
};

export function ProgressRail({
  pct,
  questionIndex,
  questionTotal,
  answeredCount,
  moduleTitle,
  contextLabel,
  variant = 'default',
  exitLabel,
  exitDisabled,
  onExit,
  aside,
  back,
  fillColor,
}: Props) {
  const progress = presentProgress(pct);
  const isOutro = variant === 'outro';
  const hasCounter = questionIndex != null && questionTotal != null && questionTotal > 0;
  const prevPctRef = useRef(progress.width);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    if (progress.width > prevPctRef.current) {
      setPulse(true);
      prevPctRef.current = progress.width;
      const timer = window.setTimeout(() => setPulse(false), 650);
      return () => window.clearTimeout(timer);
    }
    prevPctRef.current = progress.width;
  }, [progress.width]);

  const statusLabel = aside
    ? aside
    : isOutro
      ? 'Completo'
      : hasCounter
        ? `Pregunta ${questionIndex} de ${questionTotal}`
        : progress.text;

  return (
    <div className={cn(styles.rail, isOutro && styles.complete)}>
      <div className={styles.top}>
        {back ? (
          <Button variant="icon" aria-label="Anterior" onClick={back.onClick} disabled={back.disabled}>
            <ArrowLeft size={20} aria-hidden="true" />
          </Button>
        ) : <span className={styles.side} aria-hidden />}
        {contextLabel ? <p className={styles.context}>{contextLabel}</p> : null}
        {exitLabel && onExit ? (
          <Button
            variant="ghost"
            className={styles.exit}
            aria-label="Guardar y salir"
            onClick={onExit}
            disabled={exitDisabled}
          >
            Salir
            <X size={16} aria-hidden="true" />
          </Button>
        ) : <span className={styles.side} aria-hidden />}
      </div>
      {(moduleTitle || aside || (isOutro && !hasCounter)) && (
        <div className={styles.info}>
          <span className={styles.module}>{moduleTitle ?? ''}</span>
          {aside || isOutro ? (
            <span className={cn(styles.counter, isOutro && styles.done)}>{statusLabel}</span>
          ) : null}
        </div>
      )}

      <div className={styles.meter}>
        <span>{hasCounter ? `Pregunta ${questionIndex} de ${questionTotal}` : 'Exploración total'}</span>
        <span>
          {hasCounter && answeredCount != null
            ? `${answeredCount} de ${questionTotal} respondidas`
            : hasCounter
              ? `Exploración total: ${progress.amount}`
              : progress.amount}
        </span>
      </div>
      {(() => {
        const barPct = hasCounter && answeredCount != null
          ? Math.min(100, Math.max(0, Math.round((answeredCount / questionTotal!) * 100)))
          : hasCounter
            ? Math.min(100, Math.max(0, Math.round(((questionIndex! - 1) / questionTotal!) * 100)))
            : progress.width;
        const barAria = hasCounter && answeredCount != null
          ? `Pregunta ${questionIndex} de ${questionTotal}. ${answeredCount} de ${questionTotal} respuestas guardadas en este módulo. ${progress.text}`
          : hasCounter
            ? `Pregunta ${questionIndex} de ${questionTotal}. ${progress.text}`
            : progress.text;
        return (
          <div
            className={styles.track}
            role="progressbar"
            aria-valuenow={barPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={barAria}
          >
            <div
              className={cn(styles.fill, pulse && styles.pulse)}
              style={{ width: `${barPct}%`, background: fillColor ?? undefined }}
            />
          </div>
        );
      })()}
    </div>
  );
}
