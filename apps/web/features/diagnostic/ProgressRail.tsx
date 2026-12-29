'use client';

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

/** Name of this questionnaire. Personal depth is never a chapter of the 31-module catalog. */
export function questionnaireStageLabel(
  slug: string | null | undefined,
  options?: { personalDepth?: boolean },
): string {
  if (options?.personalDepth || slug?.startsWith('e-per')) return 'Exploración personal';
  if (slug?.startsWith('e-aud')) return 'Auditoría inicial';
  if (slug?.startsWith('f-rad')) return 'Radiografía';
  return 'Cuestionario';
}

type Props = {
  pct: number;
  questionIndex?: number | null;
  questionTotal?: number | null;
  moduleOrder?: number | null;
  moduleTotal?: number | null;
  passIndex?: number | null;
  passTotal?: number | null;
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

function stepWidth(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (index / total) * 100));
}

export function ProgressRail({
  pct,
  questionIndex,
  questionTotal,
  moduleOrder,
  moduleTotal,
  passIndex,
  passTotal,
  moduleTitle,
  contextLabel,
  variant = 'default',
  exitLabel,
  exitDisabled,
  onExit,
  aside,
  back,
}: Props) {
  const isOutro = variant === 'outro';
  const hasPass = passIndex != null && passTotal != null && passTotal > 0;
  const hasQuestion = questionIndex != null && questionTotal != null && questionTotal > 0;
  const hasModule = moduleOrder != null && moduleTotal != null && moduleTotal > 0;
  const barPct = hasPass
    ? stepWidth(passIndex!, passTotal!)
    : isOutro
      ? 100
      : presentProgress(pct).width;
  const local = aside
    ? aside
    : isOutro
      ? (hasPass && passIndex === passTotal ? 'Completo' : null)
      : hasQuestion
        ? `Pregunta ${questionIndex} de ${questionTotal}`
        : hasModule
          ? `Módulo ${moduleOrder} de ${moduleTotal}`
          : null;
  const barAria = hasPass
    ? `Avance del recorrido: ${passIndex} de ${passTotal}`
    : local ?? presentProgress(pct).text;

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
      <div
        className={styles.track}
        role="progressbar"
        aria-valuenow={barPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={barAria}
      >
        <div className={styles.fill} style={{ width: `${barPct}%` }} />
      </div>
      {(moduleTitle || local) ? (
        <div className={styles.info}>
          <span className={styles.module}>{moduleTitle ?? ''}</span>
          {local ? <span className={cn(styles.counter, isOutro && passIndex === passTotal && styles.done)}>{local}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
